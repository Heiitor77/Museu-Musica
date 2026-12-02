const { spawn } = require("node:child_process");
const path = require("node:path");

const rootDir = path.resolve(__dirname, "..");
const ngBin = path.join(rootDir, "node_modules", "@angular", "cli", "bin", "ng.js");

function iniciarProcesso(rotulo, args) {
  const proc = spawn(process.execPath, args, {
    cwd: rootDir,
    stdio: ["inherit", "pipe", "pipe"],
  });

  const escrever = (destino, chunk) => {
    const linhas = String(chunk).split(/\r?\n/);
    linhas.forEach((linha, indice) => {
      if (indice === linhas.length - 1 && linha === "") return;
      destino.write(`[${rotulo}] ${linha}\n`);
    });
  };

  proc.stdout.on("data", (chunk) => escrever(process.stdout, chunk));
  proc.stderr.on("data", (chunk) => escrever(process.stderr, chunk));
  return proc;
}

const backend = iniciarProcesso("API", ["--watch", path.join("src", "server.js")]);
const frontend = iniciarProcesso("FRONT", [ngBin, "serve", "--proxy-config", "proxy.conf.json"]);

let encerrando = false;
function encerrar(codigo = 0) {
  if (encerrando) return;
  encerrando = true;
  if (!backend.killed) backend.kill("SIGTERM");
  if (!frontend.killed) frontend.kill("SIGTERM");
  setTimeout(() => process.exit(codigo), 300);
}

process.on("SIGINT", () => encerrar(0));
process.on("SIGTERM", () => encerrar(0));

backend.on("exit", (code) => {
  if (!encerrando && code !== 0) {
    console.error(`[API] Encerrado com código ${code ?? 1}.`);
    encerrar(code ?? 1);
  }
});

frontend.on("exit", (code) => {
  if (!encerrando) {
    encerrar(code ?? 0);
  }
});
