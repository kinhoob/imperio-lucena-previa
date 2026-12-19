// Minimal Deno globals used by the function, for a local tsc check without Deno.
declare const Deno: {
  env: { get: (key: string) => string | undefined };
  serve: (handler: (request: Request) => Response | Promise<Response>) => void;
};
