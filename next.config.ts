import type {NextConfig} from 'next';
import { LEGACY_REDIRECTS } from './src/lib/legacy-redirects';

const ONNX_NATIVE_LIBS = [
  './node_modules/onnxruntime-node/bin/napi-v3/linux/*/libonnxruntime.so.1',
  './node_modules/onnxruntime-node/bin/napi-v3/linux/*/libonnxruntime_providers_shared.so',
];

const nextConfig: NextConfig = {
  /* config options here */
  output: 'standalone',
  // Não anuncia a tecnologia do servidor em cada resposta.
  poweredByHeader: false,
  // Permite subir várias instâncias de dev em portas diferentes (NEXT_DIST_DIR=.next-9003).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  allowedDevOrigins: ['10.62.24.75'],
  // Embedding local (src/lib/embeddings.ts): o onnxruntime-node carrega binários nativos que
  // não podem ser empacotados no bundle — ficam como require() de node_modules em runtime.
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node'],
  // O tracing do standalone copia só o onnxruntime_binding.node e deixa para trás as
  // libonnxruntime*.so (carregadas via dlopen, invisíveis ao tracer) — sem elas o container
  // falha com "Error loading shared library libonnxruntime.so.1". Listamos só o necessário:
  // o provider CUDA/TensorRT (x64) pesa ~340MB e é inútil em CPU. Rotas que usam embedText:
  outputFileTracingIncludes: {
    '/api/knowledge/embed': ONNX_NATIVE_LIBS,
    '/api/ai/chat': ONNX_NATIVE_LIBS,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    // A foto de capa mudou de nome; Reviews antigas guardam o endereço anterior.
    const capaAntiga = { source: '/showcase/fundo-:nome(t\\w+)\\.webp', destination: '/showcase/fundo-sede.webp', permanent: false };
    return [capaAntiga, ...LEGACY_REDIRECTS];
  },
  async headers() {
    const extraConnectSources: string[] = [];
    if (process.env.NEXT_PUBLIC_API_URL) {
      try {
        const parsedUrl = new URL(process.env.NEXT_PUBLIC_API_URL);
        extraConnectSources.push(parsedUrl.origin);
        extraConnectSources.push(parsedUrl.origin.replace(/^http/, 'ws'));
      } catch {
        // ignore invalid URL
      }
    }

    const cspHeader = `
      default-src 'self';
      script-src 'self' 'unsafe-inline' ${process.env.NODE_ENV === 'development' ? "'unsafe-eval'" : "'wasm-unsafe-eval'"} blob: https://cdn.jsdelivr.net;
      worker-src 'self' blob: data: 'unsafe-inline' https://cdn.jsdelivr.net;
      connect-src 'self' ${process.env.NODE_ENV === 'development' ? 'http://localhost:* ws://localhost:*' : ''} https://ipapi.co https://viacep.com.br https://*.googleapis.com https://cdn.jsdelivr.net https://api.github.com https://raw.githubusercontent.com https://lh3.googleusercontent.com https://dl.dropboxusercontent.com ${extraConnectSources.join(' ')};
      img-src 'self' blob: data: https:;
      media-src 'self' https: data: blob:;
      style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net;
      font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net;
      object-src 'none';
      base-uri 'self';
      form-action 'self';
      frame-src 'self' blob: https://*.google.com;
      frame-ancestors 'self';
      upgrade-insecure-requests;
    `.replace(/\s{2,}/g, ' ').trim();

    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: cspHeader,
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
        ],
      },
      {
        // O serviço dos avisos tem de ser conferido a cada abertura: guardado, uma correção não chegaria.
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ];
  },
};

export default nextConfig;
