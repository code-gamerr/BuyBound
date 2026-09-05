export const apiAuthHeaders = {
  "x-api-key": process.env.NEXT_PUBLIC_AGENT_API_KEY || "demo-agent-key",
};

export const apiJsonHeaders = {
  "Content-Type": "application/json",
  ...apiAuthHeaders,
};
