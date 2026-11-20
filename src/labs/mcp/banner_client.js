// A minimal stdio MCP client in Node (written for this lab): one JSON.parse per line of the server's stdout, as TypeScript clients do.
const { spawn } = require('child_process');
const [cmd, ...args] = process.argv.slice(2);
const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '';
p.stdout.on('data', d => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    try { JSON.parse(line); console.log('parsed a JSON-RPC message'); }
    catch (e) { console.log(e.name + ': ' + e.message); p.kill(); process.exit(1); }
  }
});
p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'node-lab', version: '1' } } }) + '\n');
setTimeout(() => { console.log('closing after 4 s'); p.kill(); process.exit(0); }, 4000);
