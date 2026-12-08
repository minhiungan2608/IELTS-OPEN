// End-to-end check of an installed app: drop a pack, restart, play audio, type, submit.
// Usage: node scripts/smoke-app.mjs <path to the app executable>
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { launch, wait } from './cdp-app.mjs';

const exe = process.argv[2];
assert.ok(exe, 'Pass the app executable path.');

function silentWav(seconds, rate = 8000) {
  const data = rate * seconds;
  const wav = Buffer.alloc(44 + data, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + data, 4);
  wav.write('WAVEfmt ', 8);
  [16, 1 | (1 << 16), rate, rate, 1 | (8 << 16)].forEach((v, i) => wav.writeUInt32LE(v, 16 + i * 4));
  wav.write('data', 36);
  wav.writeUInt32LE(data, 40);
  return wav;
}

const exam = (id, skill, extra = {}) => ({
  id,
  skill,
  title: id,
  sections: [{ title: 'Part 1', passage_text: `Smoke text ${id}.`, questions: [{ id: '1', type: 'fill_blank', question: `Word ___ ${id}` }], ...extra }],
  answers: { 1: 'ok' },
});

const work = mkdtempSync(path.join(tmpdir(), 'ielts-smoke-'));
const zip = new JSZip();
zip.file('listen/test.json', JSON.stringify(exam('smoke-listening', 'listening', { audioPath: 'media/a.wav' })));
zip.file('listen/media/a.wav', silentWav(20));
zip.file('catalog.csv', 'original_id,book_title,test_number\nsmoke-listening,Cambridge IELTS 99,1\nsmoke-reading,Cambridge IELTS 99,1\n');
writeFileSync(path.join(work, 'pack.zip'), await zip.generateAsync({ type: 'nodebuffer' }));
mkdirSync(path.join(work, 'folder'));
writeFileSync(path.join(work, 'folder', 'reading.json'), JSON.stringify(exam('smoke-reading', 'reading')));

const helpers = `const btn=(re)=>[...document.querySelectorAll('button')].find(b=>re.test(b.textContent.trim()));
const row=(t)=>[...document.querySelectorAll('li')].find(l=>l.querySelector('h3')?.textContent===t);
const w=(ms)=>new Promise(r=>setTimeout(r,ms));`;
const profile = path.join(work, 'profile');

let app = await launch(exe, profile);
await app.drop([path.join(work, 'pack.zip'), path.join(work, 'folder')]);
await wait(4000);
const dialog = await app.run(`document.querySelector('[role=dialog]')?.innerText ?? ''`);
assert.match(dialog, /Cambridge IELTS 99/, 'import dialog names the collection');
await app.close();

app = await launch(exe, profile);
const result = await app.run(`(async()=>{${helpers}
  const group=[...document.querySelectorAll('h2')].map(h=>h.textContent).find(t=>t.includes('Cambridge IELTS 99'));
  [...row('smoke-listening').querySelectorAll('button')].find(b=>/Làm/.test(b.textContent)).click();await w(500);
  btn(/^Practice Mode/).click();btn(/^Begin/).click();await w(1500);
  document.querySelector('[aria-label="Play audio"]').click();await w(4000);
  const audio=document.querySelector('audio');
  const state={duration:audio.duration,ready:audio.readyState,paused:audio.paused};
  const input=document.querySelector('[aria-label="Answer for Question 1"]');input.focus();
  return {state,group,played:audio.currentTime,audioError:audio.error?.code??null,focused:document.activeElement===input};
})()`);
await app.send('Input.insertText', { text: 'ok' });
const score = await app.run(`(async()=>{${helpers}
  await w(500);btn(/^Submit$/).click();await w(300);btn(/^Submit & Grade/).click();await w(1500);
  return document.body.innerText;
})()`);
writeFileSync('smoke.png', Buffer.from((await app.send('Page.captureScreenshot', {})).data, 'base64'));
await app.close();

console.log(result, app.errors);
assert.match(result.group ?? '', /2 đề/, 'both tests survived a restart in one group');
assert.ok(result.played > 0.5 && result.audioError === null, 'audio plays');
assert.ok(result.focused, 'answer box takes focus');
assert.match(score, /1\s*\/\s*1/, 'typed answer is graded');
assert.deepEqual(app.errors, []);
console.log('SMOKE OK');
process.exit(0);
