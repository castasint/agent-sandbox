import Docker from "dockerode";
import { v4 as uuidv4 } from "uuid";

const docker = new Docker({ socketPath: "/var/run/docker.sock" });
const TIMEOUT = parseInt(process.env.EXECUTION_TIMEOUT) || 10000;

export async function executeCode(code, language) {
  const id = uuidv4().slice(0, 8);
  const filename = `code_${id}.py`;
  const filepath = `/tmp/${filename}`;
  let container = null;

  try {
    container = await docker.createContainer({
      name: `sandbox-python-${id}`,
      Image: "agent-sandbox-python:latest",
      Cmd: ["python3", filepath],
      WorkingDir: "/tmp",
      NetworkDisabled: false,
      HostConfig: {
        Memory: 128 * 1024 * 1024,
        MemorySwap: 128 * 1024 * 1024,
        CpuPeriod: 100000,
        CpuQuota: 50000,
        PidsLimit: 64,
        SecurityOpt: ["no-new-privileges"],
        CapDrop: ["ALL"],
      },
    });

    await container.putArchive(makeTar(filename, code), { path: "/tmp" });
    await container.start();

    const { stdout, stderr, timedOut } = await waitFor(container, TIMEOUT);
    const info = await container.inspect();

    return {
      stdout: stdout.slice(0, 65536),
      stderr: (stderr + (timedOut ? "\n⏱ Timed out (10s)" : "")).slice(0, 65536),
      exitCode: timedOut ? 124 : info.State.ExitCode,
      timedOut,
      executionId: id,
    };
  } finally {
    try { await container?.remove({ force: true }); } catch {}
  }
}

async function waitFor(container, timeout) {
  let timedOut = false, stdout = "", stderr = "";
  const timer = setTimeout(async () => { timedOut = true; try { await container.kill(); } catch {} }, timeout);

  try {
    const logStream = await container.logs({ follow: true, stdout: true, stderr: true });
    const chunks = [];
    for await (const chunk of logStream) chunks.push(chunk);
    const buf = Buffer.concat(chunks);
    let pos = 0;
    while (pos + 8 <= buf.length) {
      const type = buf[pos], size = buf.readUInt32BE(pos + 4);
      const payload = buf.slice(pos + 8, pos + 8 + size).toString("utf8");
      if (type === 1) stdout += payload;
      else if (type === 2) stderr += payload;
      pos += 8 + size;
    }
  } catch {}

  clearTimeout(timer);
  return { stdout, stderr, timedOut };
}

function makeTar(name, content) {
  const data = Buffer.from(content, "utf8");
  const header = Buffer.alloc(512);
  Buffer.from(name).copy(header, 0, 0, Math.min(name.length, 100));
  Buffer.from("0000644\0").copy(header, 100);
  Buffer.from("0001000\0").copy(header, 108);
  Buffer.from("0001000\0").copy(header, 116);
  Buffer.from(data.length.toString(8).padStart(11, "0") + "\0").copy(header, 124);
  Buffer.from(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0").copy(header, 136);
  Buffer.from("        ").copy(header, 148);
  header[156] = 0x30;
  let cs = 0; for (let i = 0; i < 512; i++) cs += header[i];
  Buffer.from(cs.toString(8).padStart(6, "0") + "\0 ").copy(header, 148);
  const pad = Buffer.alloc(512 - (data.length % 512 || 512));
  return Buffer.concat([header, data, pad.length ? pad : Buffer.alloc(0), Buffer.alloc(1024)]);
}
