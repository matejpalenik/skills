export async function runJob(job, input, { deliver, sleep }) {
  const payload = job.encode(input);
  for (let attempts = 1; attempts <= job.maxRetries + 1; attempts += 1) {
    try {
      await deliver(payload);
      return { payload, attempts };
    } catch (error) {
      if (error?.code !== "TRANSIENT" || attempts > job.maxRetries) throw error;
      await sleep(job.delayMs);
    }
  }
}
