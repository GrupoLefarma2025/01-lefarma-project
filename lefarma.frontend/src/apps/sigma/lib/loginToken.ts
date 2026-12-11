export interface LoginTokenCredentials {
  username: string;
  password: string;
  domain: string;
}

export function decryptLoginToken(token: string): LoginTokenCredentials | null {
  try {
    let decoded: string;
    try {
      decoded = decodeURIComponent(token);
    } catch {
      decoded = token;
    }

    const base64 = decoded.split('').reverse().join('');
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const data = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(data) as Partial<LoginTokenCredentials>;

    if (!parsed.username || !parsed.password || !parsed.domain) {
      return null;
    }

    return {
      username: parsed.username,
      password: parsed.password,
      domain: parsed.domain,
    };
  } catch {
    return null;
  }
}
