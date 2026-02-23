import { ProxyOptions, defineConfig, loadEnv } from "vite";
import topLevelAwait from "vite-plugin-top-level-await";
import fs from "fs";
import path from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());

  const proxyConf: Record<string, string | ProxyOptions> = env.VITE_QUEUE_API_URL
    ? {
        "/api": {
          target: env.VITE_QUEUE_API_URL,
          changeOrigin: true,
        },
      }
    : {};

  // HTTPS is OPTIONAL now (good for local dev, still supports RunPod)
  const useHttps = env.VITE_USE_HTTPS === "true";

  const certPath = path.resolve(__dirname, "cert.pem");
  const keyPath = path.resolve(__dirname, "key.pem");

  const httpsConfig =
    useHttps && fs.existsSync(certPath) && fs.existsSync(keyPath)
      ? {
          cert: fs.readFileSync(certPath),
          key: fs.readFileSync(keyPath),
        }
      : false;

  return {
    server: {
      host: "0.0.0.0",
      https: httpsConfig,
      proxy: {
        ...proxyConf,
      },
    },
    plugins: [
      topLevelAwait({
        promiseExportName: "__tla",
        promiseImportName: (i) => `__tla_${i}`,
      }),
    ],
  };
});