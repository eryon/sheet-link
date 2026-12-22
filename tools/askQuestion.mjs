import readline from 'node:readline';

// readline's async iterator buffers lines, so piped stdin (all lines at once) works as well as a TTY.
// Call closeQuestions() when done to release stdin and let the process exit.
let rl;
let lines;

export const askQuestion = async (question) => {
  rl ??= readline.createInterface({ input: process.stdin, output: process.stdout });
  lines ??= rl[Symbol.asyncIterator]();
  process.stdout.write(question);
  const { value } = await lines.next();
  return (value ?? '').trim();
};

export const closeQuestions = () => {
  rl?.close();
  rl = lines = undefined;
};
