/* global console, Buffer, process */
// A stand-in for Sentry on this computer: writes down what a check sends. node sentry.mjs <port> <folder>, then the game with
// --sentry=http://key@127.0.0.1:<port>/7
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
const [port, folder] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
let n = 0;
createServer((ask, answer) => {
  const all = [];
  ask.on('data', (d) => all.push(d));
  ask.on('end', () => {
    const b = Buffer.concat(all);
    let at = 0;
    const line = () => {
      const to = b.indexOf(10, at);
      const s = b.subarray(at, to).toString();
      at = to + 1;
      return JSON.parse(s);
    };
    console.log(ask.url, ask.headers['x-sentry-auth'], JSON.stringify(line()));
    while (at < b.length) {
      const head = line();
      if (head.length === undefined) console.log(head.type, JSON.stringify(line()).slice(0, 900));
      else {
        writeFileSync(`${folder}/${++n}-${head.filename}`, b.subarray(at, at + head.length));
        at += head.length + 1;
        console.log('attachment', JSON.stringify(head));
      }
    }
    answer.end('{}');
  });
}).listen(Number(port), '127.0.0.1');
