declare global {
  interface Window {
    DEVCONNECT_CONFIG?: {
      apiUrl: string;
      skillmapUrl: string;
    };
  }
}

if (!window.DEVCONNECT_CONFIG && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
  throw new Error('Missing DevConnect configuration (config.js)');
}

const config = window.DEVCONNECT_CONFIG ?? {
  apiUrl: 'http://localhost:3000',
  skillmapUrl: 'http://localhost:3001',
};

function origin(value: string): string {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value) {
    throw new Error(`Invalid application origin: ${value}`);
  }
  return url.origin;
}

export const apiUrl = origin(config.apiUrl);
export const skillmapUrl = origin(config.skillmapUrl);
