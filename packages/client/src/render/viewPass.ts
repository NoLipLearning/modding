/** Browser and comparison runs use their original presentation code. */
type Pass = { Run(op: number, buffer: Float64Array, input: number, output: number): void };
/** The short way into C# (Assets/Scripts/QuickCalls.cs): some fifteen times less for each call. Without it, --old-calls, as before. */
type Quick = {
  Open(pass: Pass, buffer: Float64Array): number;
  Run(line: number, op: number, input: number, output: number): void;
};
export function viewPass(key: string, size: number) {
  const hosts = (globalThis as unknown as { hosts?: Record<string, Pass> & { quick?: Quick } }).hosts;
  const host = hosts?.[key];
  if (!host) return undefined;
  const data = new Float64Array(size);
  const quick = hosts?.quick;
  const line = quick ? quick.Open(host, data) : -1;
  if (quick && line >= 0) {
    const go = quick.Run;
    return {
      data,
      run(op: number, input: number, output: number) {
        go(line, op, input, output);
        return data;
      },
    };
  }
  return {
    data,
    run(op: number, input: number, output: number) {
      host.Run(op, data, input, output);
      return data;
    },
  };
}
