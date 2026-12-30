/** Browser and comparison runs use their original presentation code. */
type Pass = { Run(op: number, buffer: Float64Array, input: number, output: number): void };
export function viewPass(key: string, size: number) {
  const host = (globalThis as unknown as { hosts?: Record<string, Pass> }).hosts?.[key];
  if (!host) return undefined;
  const data = new Float64Array(size);
  return {
    data,
    run(op: number, input: number, output: number) {
      host.Run(op, data, input, output);
      return data;
    },
  };
}
