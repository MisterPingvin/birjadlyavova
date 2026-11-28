//! Запуск локальних сервісів (Docker, БД, FastAPI) разом із десктопною програмою.

use serde::Serialize;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread::sleep;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const API_PORT: u16 = 8000;
const COMPOSE_FILE: &str = "infra/compose/docker-compose.dev.yml";

/// Процес API, запущений програмою. `None`, якщо API вже працював до запуску.
#[derive(Default, Clone)]
pub struct Backend(Arc<Mutex<Option<Child>>>);

#[derive(Serialize, Clone)]
struct Progress {
    step: &'static str,
}

fn report(app: &AppHandle, step: &'static str) {
    // Якщо вікно вже закрите, повідомляти нікого.
    let _ = app.emit("boot-progress", Progress { step });
}

fn project_root() -> Result<PathBuf, String> {
    let root = std::env::var_os("FINSIGHT_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("../../.."));
    if root.join(COMPOSE_FILE).is_file() {
        Ok(root)
    } else {
        Err(format!(
            "Не знайдено папку проєкту: {}. Задайте змінну середовища FINSIGHT_HOME.",
            root.display()
        ))
    }
}

fn open_log(path: &Path) -> Result<File, String> {
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .map_err(|e| format!("Не вдалося відкрити лог {}: {e}", path.display()))
}

fn log_tail(path: &Path) -> String {
    let bytes = fs::read(path).unwrap_or_default();
    let text = String::from_utf8_lossy(&bytes);
    let mut lines: Vec<&str> = text.lines().rev().take(8).collect();
    lines.reverse();
    lines.join("\n")
}

fn hidden(program: impl AsRef<std::ffi::OsStr>, cwd: &Path, log: &Path) -> Result<Command, String> {
    let out = open_log(log)?;
    let err = out.try_clone().map_err(|e| e.to_string())?;
    let mut cmd = Command::new(program);
    cmd.current_dir(cwd)
        .env("PYTHONUTF8", "1")
        .stdin(Stdio::null())
        .stdout(out)
        .stderr(err)
        .creation_flags(CREATE_NO_WINDOW);
    Ok(cmd)
}

/// Виконує команду з обмеженням часу. Вивід іде в лог.
fn run(mut cmd: Command, timeout: Duration) -> Result<(), String> {
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let started = Instant::now();
    loop {
        match child.try_wait().map_err(|e| e.to_string())? {
            Some(status) if status.success() => return Ok(()),
            Some(status) => return Err(format!("команда завершилась з помилкою ({status})")),
            None if started.elapsed() > timeout => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("перевищено час очікування".into());
            }
            None => sleep(Duration::from_millis(300)),
        }
    }
}

fn http_get(path: &str) -> Option<String> {
    let addr = SocketAddr::from(([127, 0, 0, 1], API_PORT));
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(1)).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(5))).ok()?;
    write!(stream, "GET {path} HTTP/1.0\r\nHost: localhost\r\n\r\n").ok()?;
    let mut response = String::new();
    stream.read_to_string(&mut response).ok()?;
    Some(response)
}

fn api_ready() -> bool {
    http_get("/ready").is_some_and(|r| {
        r.lines().next().is_some_and(|l| l.contains(" 200 "))
            && r.contains("\"database\":\"connected\"")
    })
}

fn ensure_docker(root: &Path, log: &Path) -> Result<(), String> {
    let docker_up = || -> Result<bool, String> {
        let mut cmd = hidden("docker", root, log)?;
        cmd.arg("info").stdout(Stdio::null()).stderr(Stdio::null());
        Ok(run(cmd, Duration::from_secs(20)).is_ok())
    };
    if docker_up()? {
        return Ok(());
    }
    let program_files = std::env::var("ProgramFiles").unwrap_or_else(|_| r"C:\Program Files".into());
    let desktop = Path::new(&program_files).join(r"Docker\Docker\Docker Desktop.exe");
    Command::new(&desktop)
        .spawn()
        .map_err(|_| "Docker Desktop не знайдено. Встановіть його та спробуйте ще раз.".to_string())?;
    let started = Instant::now();
    while started.elapsed() < Duration::from_secs(180) {
        sleep(Duration::from_secs(3));
        if docker_up()? {
            return Ok(());
        }
    }
    Err("Docker Desktop не запустився за 3 хвилини. Відкрийте його вручну та натисніть «Повторити».".into())
}

/// Прив'язує процес до Job Object: Windows завершить його разом із дочірніми,
/// щойно програма закриється — навіть аварійно.
fn kill_with_app(child: &Child) {
    use std::os::windows::io::AsRawHandle;
    use std::sync::OnceLock;
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    // Дескриптор навмисно не закривається: це робить система під час виходу.
    static JOB: OnceLock<usize> = OnceLock::new();
    let job = *JOB.get_or_init(|| unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            std::ptr::from_ref(&info).cast(),
            std::mem::size_of_val(&info) as u32,
        );
        job as usize
    });
    unsafe {
        AssignProcessToJobObject(job as _, child.as_raw_handle() as _);
    }
}

fn boot(app: &AppHandle, backend: &Backend) -> Result<(), String> {
    // Замок тримається весь запуск, щоб паралельний виклик не підняв другий API.
    let mut slot = backend.0.lock().map_err(|e| e.to_string())?;
    if api_ready() {
        return Ok(());
    }
    if let Some(mut old) = slot.take() {
        let _ = old.kill();
        let _ = old.wait();
    }

    let root = project_root()?;
    let logs = root.join("var/logs");
    fs::create_dir_all(&logs).map_err(|e| e.to_string())?;
    let boot_log = logs.join("desktop-boot.log");
    let api_log = logs.join("desktop-api.log");
    // Кожен запуск починає чисті логи.
    File::create(&boot_log).map_err(|e| e.to_string())?;

    let python = root.join(r".venv\Scripts\python.exe");
    if !python.is_file() {
        return Err("Не знайдено Python-середовище. Виконайте `uv sync --all-packages`.".into());
    }
    let fail = |what: &str, e: String| format!("{what}: {e}\n\n{}", log_tail(&boot_log));

    report(app, "docker");
    ensure_docker(&root, &boot_log)?;

    report(app, "database");
    let mut compose = hidden("docker", &root, &boot_log)?;
    compose.args(["compose", "-f", COMPOSE_FILE, "up", "-d", "--wait", "postgres", "redis"]);
    // Перший запуск може завантажувати образи.
    run(compose, Duration::from_secs(600)).map_err(|e| fail("Не вдалося запустити базу даних", e))?;

    report(app, "migrate");
    let mut migrate = hidden(&python, &root.join("services/api"), &boot_log)?;
    migrate.args(["-m", "alembic", "upgrade", "head"]);
    run(migrate, Duration::from_secs(120)).map_err(|e| fail("Не вдалося оновити схему БД", e))?;

    report(app, "api");
    File::create(&api_log).map_err(|e| e.to_string())?;
    let mut api = hidden(&python, &root, &api_log)?;
    api.args([
        "-m", "uvicorn", "--app-dir", "services/api", "app.main:app", "--host", "127.0.0.1",
        "--port",
    ])
    .arg(API_PORT.to_string());
    let child = api.spawn().map_err(|e| format!("Не вдалося запустити API: {e}"))?;
    kill_with_app(&child);
    let child = slot.insert(child);

    let started = Instant::now();
    while !api_ready() {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!(
                "API зупинився під час запуску ({status}). Можливо, порт {API_PORT} зайнятий.\n\n{}",
                log_tail(&api_log)
            ));
        }
        if started.elapsed() > Duration::from_secs(90) {
            return Err(format!("API не відповідає.\n\n{}", log_tail(&api_log)));
        }
        sleep(Duration::from_millis(500));
    }

    // Демо-дані додаються лише в порожню базу, щоб не повертати видалене користувачем.
    let empty = http_get("/api/v1/instruments").is_some_and(|r| r.trim_end().ends_with("[]"));
    if empty {
        report(app, "seed");
        let mut seed = hidden(&python, &root, &boot_log)?;
        seed.arg("scripts/seed.py");
        run(seed, Duration::from_secs(120)).map_err(|e| fail("Не вдалося додати демо-дані", e))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn boot_backend(app: AppHandle, backend: State<'_, Backend>) -> Result<(), String> {
    let backend = backend.inner().clone();
    tauri::async_runtime::spawn_blocking(move || boot(&app, &backend))
        .await
        .map_err(|e| e.to_string())?
}
