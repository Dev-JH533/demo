// Stop hook: 마지막 사용자 질문과 Claude 답변을 qa-log.md 에 추가 기록
const fs = require('fs');
const path = require('path');

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(raw || '{}');
    const cwd = input.cwd || process.cwd();
    const logFile = path.join(cwd, 'qa-log.md');

    let entries = [];
    if (input.transcript_path && fs.existsSync(input.transcript_path)) {
      entries = fs.readFileSync(input.transcript_path, 'utf8')
        .split('\n').filter(Boolean)
        .map((l) => { try { return JSON.parse(l); } catch { return null; } })
        .filter(Boolean);
    }

    const textOf = (content) => {
      if (typeof content === 'string') return content;
      if (Array.isArray(content))
        return content.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n');
      return '';
    };
    const isRealPrompt = (e) => {
      if (e.type !== 'user' || e.isMeta || !e.message) return false;
      const c = e.message.content;
      if (Array.isArray(c) && c.some((b) => b && b.type === 'tool_result')) return false;
      return textOf(c).trim().length > 0;
    };

    let idx = -1;
    for (let i = entries.length - 1; i >= 0; i--) if (isRealPrompt(entries[i])) { idx = i; break; }

    // 슬래시 명령의 태그(<command-name>, <command-args> 등)를 "/명령 인자" 형태로 정리
    const cleanPrompt = (t) => {
      const name = (t.match(/<command-name>([\s\S]*?)<\/command-name>/) || [])[1];
      if (!name) return t;
      const args = (t.match(/<command-args>([\s\S]*?)<\/command-args>/) || [])[1] || '';
      return `${name.trim()} ${args.trim()}`.trim();
    };

    const question = idx >= 0 ? cleanPrompt(textOf(entries[idx].message.content).trim()) : '(질문을 찾지 못함)';
    let answer = (input.last_assistant_message || '').trim();
    if (!answer && idx >= 0) {
      answer = entries.slice(idx + 1)
        .filter((e) => e.type === 'assistant' && e.message)
        .map((e) => textOf(e.message.content)).filter((t) => t.trim()).join('\n\n').trim();
    }
    if (!answer) answer = '(답변 텍스트 없음)';

    const ts = new Date().toLocaleString('ko-KR', { hour12: false });
    const block = `\n## ${ts}\n\n### 질문\n${question}\n\n### 답변\n${answer}\n\n---\n`;
    fs.appendFileSync(logFile, block, 'utf8');
  } catch (err) {
    process.stderr.write('log-qa hook error: ' + err.message + '\n');
  }
});
