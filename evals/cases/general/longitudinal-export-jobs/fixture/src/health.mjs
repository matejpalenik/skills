export const healthJob = {
  maxRetries: 1,
  delayMs: 5,
  encode: ({ status }) => "status=" + status,
};
