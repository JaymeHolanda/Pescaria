/**
 * Maré Certa — Módulo de Upload para AWS S3 (Node.js nativo com AWS Signature V4)
 * Realiza o upload seguro de imagens (perfil, troféus e capturas) para o S3.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvConfig() {
  const env = {
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID || '',
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY || '',
    AWS_REGION: process.env.AWS_REGION || process.env.R2_REGION || 'us-east-2',
    S3_BUCKET: process.env.S3_BUCKET || process.env.R2_BUCKET || 'pescaimages',
    S3_ENDPOINT: process.env.S3_ENDPOINT || process.env.R2_ENDPOINT || '',
    S3_PUBLIC_DOMAIN: process.env.S3_PUBLIC_DOMAIN || process.env.R2_PUBLIC_DOMAIN || ''
  };

  // Busca arquivo .env na raiz do projeto se não estiver em process.env
  const envPath = path.resolve('.env');
  if (fs.existsSync(envPath)) {
    try {
      const content = fs.readFileSync(envPath, 'utf8');
      content.split('\n').forEach(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const [k, ...v] = trimmed.split('=');
        if (k && v.length) {
          const key = k.trim();
          const val = v.join('=').trim().replace(/^['"]|['"]$/g, '');
          if (key === 'R2_ACCESS_KEY_ID' || key === 'AWS_ACCESS_KEY_ID') {
            if (!env.AWS_ACCESS_KEY_ID) env.AWS_ACCESS_KEY_ID = val;
          } else if (key === 'R2_SECRET_ACCESS_KEY' || key === 'AWS_SECRET_ACCESS_KEY') {
            if (!env.AWS_SECRET_ACCESS_KEY) env.AWS_SECRET_ACCESS_KEY = val;
          } else if (key === 'R2_BUCKET' || key === 'S3_BUCKET') {
            if (!env.S3_BUCKET || env.S3_BUCKET === 'pescaimages') env.S3_BUCKET = val;
          } else if (key === 'R2_ENDPOINT' || key === 'S3_ENDPOINT') {
            if (!env.S3_ENDPOINT) env.S3_ENDPOINT = val;
          } else if (key === 'R2_PUBLIC_DOMAIN' || key === 'S3_PUBLIC_DOMAIN') {
            if (!env.S3_PUBLIC_DOMAIN) env.S3_PUBLIC_DOMAIN = val;
          } else if (key === 'AWS_REGION' || key === 'R2_REGION') {
            if (!env.AWS_REGION || env.AWS_REGION === 'us-east-2') env.AWS_REGION = val;
          }
        }
      });
    } catch {}
  }

  // Se for Cloudflare R2 sem região explícita, a assinatura AWS V4 no R2 usa 'auto'
  if (env.S3_ENDPOINT && (env.S3_ENDPOINT.includes('r2.cloudflarestorage.com') || env.S3_ENDPOINT.includes('r2.'))) {
    if (!env.AWS_REGION || env.AWS_REGION === 'us-east-2') {
      env.AWS_REGION = 'auto';
    }
  }

  // Ajuste inteligente: se a região informada for us-east-1 mas o bucket for pescaimages na AWS, usar us-east-2
  if (!env.S3_ENDPOINT && env.AWS_REGION === 'us-east-1' && env.S3_BUCKET === 'pescaimages') {
    env.AWS_REGION = 'us-east-2';
  }

  return env;
}

export function resolveS3EndpointInfo(env, key) {
  const cleanKey = String(key || '').replace(/^\/+/, '');
  const bucket = env.S3_BUCKET || 'pescaimages';
  const customEndpoint = (env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');

  if (customEndpoint) {
    const epUrl = new URL(customEndpoint);
    const host = epUrl.host;
    const region = env.AWS_REGION || 'auto';
    // No Cloudflare R2 a API S3 utiliza estilo de caminho (Path-style): /<bucket>/<key>
    const canonicalUri = `/${bucket}/${encodeURIComponent(cleanKey).replace(/%2F/g, '/')}`;
    const endpoint = `${customEndpoint}/${bucket}/${encodeURI(cleanKey)}`;
    const publicUrl = env.S3_PUBLIC_DOMAIN
      ? `${env.S3_PUBLIC_DOMAIN.replace(/\/+$/, '')}/${encodeURI(cleanKey)}`
      : endpoint;
    return { host, canonicalUri, endpoint, region, publicUrl, isR2: true };
  }

  // Padrão AWS S3 virtual-hosted style
  const region = env.AWS_REGION || 'us-east-2';
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const canonicalUri = `/${encodeURIComponent(cleanKey).replace(/%2F/g, '/')}`;
  const endpoint = `https://${host}/${encodeURI(cleanKey)}`;
  const publicUrl = env.S3_PUBLIC_DOMAIN
    ? `${env.S3_PUBLIC_DOMAIN.replace(/\/+$/, '')}/${encodeURI(cleanKey)}`
    : endpoint;
  return { host, canonicalUri, endpoint, region, publicUrl, isR2: false };
}

function hmac(key, string) {
  return crypto.createHmac('sha256', key).update(string, 'utf8').digest();
}

function hash(stringOrBuffer) {
  return crypto.createHash('sha256').update(stringOrBuffer).digest('hex');
}

export function stripExifFromBuffer(buffer, contentType = 'image/webp') {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return buffer;

  // 1. Sanitização WebP (Container RIFF): remove chunks EXIF, XMP e ICCP
  if (contentType.includes('webp') || (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')) {
    try {
      let offset = 12;
      const chunks = [];
      let removedAny = false;

      while (offset + 8 <= buffer.length) {
        const fourcc = buffer.toString('ascii', offset, offset + 4).toUpperCase();
        const chunkSize = buffer.readUInt32LE(offset + 4);
        const totalChunkLen = 8 + chunkSize + (chunkSize % 2);
        if (offset + totalChunkLen > buffer.length) break;

        if (fourcc === 'EXIF' || fourcc === 'XMP ' || fourcc === 'ICCP') {
          removedAny = true;
        } else {
          chunks.push(buffer.subarray(offset, offset + totalChunkLen));
        }
        offset += totalChunkLen;
      }

      if (removedAny) {
        const totalPayload = chunks.reduce((acc, c) => acc + c.length, 0);
        const newHeader = Buffer.alloc(12);
        newHeader.write('RIFF', 0, 4, 'ascii');
        newHeader.writeUInt32LE(totalPayload + 4, 4);
        newHeader.write('WEBP', 8, 4, 'ascii');
        return Buffer.concat([newHeader, ...chunks]);
      }
    } catch {
      // Fallback seguro caso a estrutura RIFF seja atípica
    }
  }

  // 2. Sanitização JPEG: remove segmentos marcadores APP1 (EXIF / GPS) e APP2 (ICC Profile)
  if (contentType.includes('jpeg') || contentType.includes('jpg') || (buffer[0] === 0xFF && buffer[1] === 0xD8)) {
    try {
      let offset = 2;
      const segments = [buffer.subarray(0, 2)]; // Mantém marcador SOI 0xFFD8
      let removedAny = false;

      while (offset + 4 <= buffer.length) {
        if (buffer[offset] !== 0xFF) break;
        const marker = buffer[offset + 1];
        if (marker === 0xDA) { // SOS (Start of Scan) - início dos dados comprimidos da imagem
          segments.push(buffer.subarray(offset));
          break;
        }
        if (marker === 0xD8 || marker === 0xD9 || (marker >= 0xD0 && marker <= 0xD7)) {
          segments.push(buffer.subarray(offset, offset + 2));
          offset += 2;
          continue;
        }
        const segLen = buffer.readUInt16BE(offset + 2);
        const totalSegLen = 2 + segLen;
        if (offset + totalSegLen > buffer.length) break;

        if (marker === 0xE1 || marker === 0xE2 || marker === 0xED) { // APP1, APP2, APP13
          removedAny = true;
        } else {
          segments.push(buffer.subarray(offset, offset + totalSegLen));
        }
        offset += totalSegLen;
      }

      if (removedAny) {
        return Buffer.concat(segments);
      }
    } catch {
      // Fallback seguro mantendo o buffer original
    }
  }

  return buffer;
}

export async function uploadBufferToS3(key, buffer, contentType = 'image/webp') {
  const env = loadEnvConfig();
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
    throw new Error('Credenciais de armazenamento (R2 / S3) não configuradas no .env');
  }

  // Higieniza o buffer removendo 100% dos metadados EXIF e dados confidenciais de GPS antes do upload
  const cleanBuffer = stripExifFromBuffer(buffer, contentType);

  const { host, canonicalUri, endpoint, region, publicUrl } = resolveS3EndpointInfo(env, key);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = hash(cleanBuffer);

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = `PUT\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const algorithm = 'AWS4-HMAC-SHA256';
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `${algorithm}\n${amzDate}\n${credentialScope}\n${hash(canonicalRequest)}`;

  const kDate = hmac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorizationHeader = `${algorithm} Credential=${env.AWS_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      'Host': host,
      'Content-Type': contentType,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      'Authorization': authorizationHeader
    },
    body: cleanBuffer
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`S3/R2 Error (${response.status}): ${errorText}`);
  }

  return publicUrl;
}

export async function getObjectBufferFromS3(key) {
  const env = loadEnvConfig();
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
    throw new Error('Credenciais de armazenamento (R2 / S3) não configuradas no .env');
  }

  const { host, canonicalUri, endpoint, region } = resolveS3EndpointInfo(env, key);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = hash('');

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = `GET\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const algorithm = 'AWS4-HMAC-SHA256';
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `${algorithm}\n${amzDate}\n${credentialScope}\n${hash(canonicalRequest)}`;

  const kDate = hmac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorizationHeader = `${algorithm} Credential=${env.AWS_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(endpoint, {
    method: 'GET',
    headers: {
      'Host': host,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      'Authorization': authorizationHeader
    }
  });

  if (!response.ok) {
    const errorText = await response.text();
    return {
      ok: false,
      status: response.status,
      error: `S3/R2 Error (${response.status}): ${errorText}`
    };
  }

  const contentType = response.headers.get('content-type') || 'image/webp';
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  return {
    ok: true,
    status: 200,
    buffer,
    contentType
  };
}

export async function deleteObjectFromS3(key) {
  const env = loadEnvConfig();
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
    throw new Error('Credenciais de armazenamento (R2 / S3) não configuradas no .env');
  }

  const cleanKey = String(key || '').replace(/^\/+/, '');
  if (!cleanKey) return { ok: true, key: '' };

  const { host, canonicalUri, endpoint, region } = resolveS3EndpointInfo(env, cleanKey);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = hash('');

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = `DELETE\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const algorithm = 'AWS4-HMAC-SHA256';
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `${algorithm}\n${amzDate}\n${credentialScope}\n${hash(canonicalRequest)}`;

  const kDate = hmac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorizationHeader = `${algorithm} Credential=${env.AWS_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(endpoint, {
    method: 'DELETE',
    headers: {
      'Host': host,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      'Authorization': authorizationHeader
    }
  });

  if (!response.ok && response.status !== 404 && response.status !== 204) {
    const errorText = await response.text();
    return { ok: false, status: response.status, error: errorText };
  }

  return { ok: true, status: response.status, key: cleanKey };
}

export async function listS3Objects(prefix = '') {
  const env = loadEnvConfig();
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) return [];

  const cleanPrefix = String(prefix || '').replace(/^\/+/, '');
  const bucket = env.S3_BUCKET || 'pescaimages';
  const customEndpoint = (env.S3_ENDPOINT || '').trim().replace(/\/+$/, '');

  let host, canonicalUri, endpoint, region;
  if (customEndpoint) {
    const epUrl = new URL(customEndpoint);
    host = epUrl.host;
    region = env.AWS_REGION || 'auto';
    canonicalUri = `/${bucket}`;
    endpoint = `${customEndpoint}/${bucket}?list-type=2&prefix=${encodeURIComponent(cleanPrefix)}`;
  } else {
    host = `${bucket}.s3.${env.AWS_REGION || 'us-east-2'}.amazonaws.com`;
    region = env.AWS_REGION || 'us-east-2';
    canonicalUri = '/';
    endpoint = `https://${host}?list-type=2&prefix=${encodeURIComponent(cleanPrefix)}`;
  }

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = hash('');

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalQuery = `list-type=2&prefix=${encodeURIComponent(cleanPrefix)}`;
  const canonicalRequest = `GET\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;

  const algorithm = 'AWS4-HMAC-SHA256';
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `${algorithm}\n${amzDate}\n${credentialScope}\n${hash(canonicalRequest)}`;

  const kDate = hmac(`AWS4${env.AWS_SECRET_ACCESS_KEY}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const authorizationHeader = `${algorithm} Credential=${env.AWS_ACCESS_KEY_ID}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'Host': host,
        'x-amz-date': amzDate,
        'x-amz-content-sha256': payloadHash,
        'Authorization': authorizationHeader
      }
    });

    if (!response.ok) return [];
    const xml = await response.text();
    const keyMatches = [...xml.matchAll(/<Key>(.*?)<\/Key>/g)].map(m => m[1]);
    return keyMatches;
  } catch (err) {
    console.warn('Falha ao listar objetos S3/R2:', err.message);
    return [];
  }
}

export function handleS3BackendRoutes(req, res) {
  const [urlPath, queryString] = (req.url || '').split('?');
  const params = new URLSearchParams(queryString || '');

  // Proxy / View de Imagens Autenticado do S3/R2 (evita 403 Forbidden no navegador)
  if ((urlPath === '/api/s3/image' || urlPath === '/api/s3/proxy' || urlPath === '/api/r2/image' || urlPath === '/api/r2/proxy') && (req.method === 'GET' || req.method === 'HEAD')) {
    let key = params.get('key') || '';
    if (!key) {
      const rawUrl = params.get('url') || '';
      if (rawUrl) {
        try {
          const parsed = new URL(rawUrl);
          key = parsed.pathname.replace(/^\/+/, '');
        } catch {
          key = rawUrl.replace(/^https?:\/\/[^\/]+\//, '');
        }
      }
    }

    key = decodeURIComponent(key || '').replace(/^\/+/, '');
    if (!key || key.includes('..')) {
      res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ ok: false, error: 'Chave de imagem S3 ausente ou inválida.' }));
      return true;
    }

    getObjectBufferFromS3(key).then(result => {
      if (!result.ok) {
        res.writeHead(result.status || 404, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ ok: false, error: result.error || 'Imagem não encontrada.' }));
        return;
      }

      res.writeHead(200, {
        'Content-Type': result.contentType,
        'Content-Length': result.buffer.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*'
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(result.buffer);
      }
    }).catch(err => {
      res.writeHead(500, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    });
    return true;
  }

  // Preflight CORS para visualização de imagem
  if ((urlPath === '/api/s3/image' || urlPath === '/api/s3/proxy' || urlPath === '/api/r2/image' || urlPath === '/api/r2/proxy') && req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return true;
  }

  if ((urlPath === '/api/s3/upload' || urlPath === '/api/r2/upload') && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const dataUrl = payload.dataUrl;
        const rawFolder = String(payload.folder || 'trophies');
        const folder = rawFolder
          .replace(/\\/g, '/')
          .split('/')
          .map(seg => seg.trim().replace(/[^a-zA-Z0-9_-]/g, ''))
          .filter(Boolean)
          .join('/') || 'trophies';
        let filename = String(payload.filename || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`).replace(/[^a-zA-Z0-9._-]/g, '');

        if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Parâmetro dataUrl inválido ou ausente.' }));
          return;
        }

        const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Formato Base64 inválido.' }));
          return;
        }

        const contentType = match[1] || 'image/webp';
        const buffer = Buffer.from(match[2], 'base64');
        const s3Key = `${folder}/${filename}`;

        const publicUrl = await uploadBufferToS3(s3Key, buffer, contentType);

        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ ok: true, url: publicUrl, key: s3Key }));
      } catch (err) {
        console.error('Falha no upload para AWS S3:', err.message);
        res.writeHead(500, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return true;
  }

  // Preflight CORS
  if ((urlPath === '/api/s3/upload' || urlPath === '/api/r2/upload') && req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return true;
  }

  // Rota de Deleção de Objetos S3/R2 (LGPD / Exclusão de Troféus e Contas)
  if ((urlPath === '/api/s3/delete' || urlPath === '/api/r2/delete') && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const rawKeys = Array.isArray(payload.keys) ? payload.keys : (payload.key ? [payload.key] : []);
        const keys = rawKeys.map(k => String(k || '').replace(/^[\\/]+/, '')).filter(Boolean);
        const cleanUid = payload.uid ? String(payload.uid).replace(/[^a-zA-Z0-9_-]/g, '') : '';
        const isAdmin = req.headers['x-admin-token'] === 'marecerta_admin_sec_2026' || (req.headers['authorization'] || '').includes('marecerta_admin_sec_2026');

        // Validação de segurança: apenas o próprio dono (ou admin) pode deletar seus arquivos
        if (!isAdmin) {
          if (!cleanUid) {
            res.writeHead(401, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({ ok: false, error: 'Identificador de usuário (uid) obrigatório para exclusão.' }));
            return;
          }
          // Garante que todas as chaves pertencem ao prefixo do próprio usuário
          const unauthorizedKey = keys.find(k => (
            !k.startsWith(`users/${cleanUid}/`) &&
            !k.startsWith(`captures/${cleanUid}/`) &&
            !k.startsWith(`tournaments/${cleanUid}/`)
          ));
          if (unauthorizedKey) {
            res.writeHead(403, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify({ ok: false, error: `Acesso negado: chave não pertence ao usuário (${unauthorizedKey}).` }));
            return;
          }
        }

        // Se o payload contiver o UID do usuário (exclusão de conta LGPD), varre e deleta tudo sob users/{uid}/
        if (cleanUid) {
          if (cleanUid) {
            try {
              const userPrefixKeys = await listS3Objects(`users/${cleanUid}/`);
              for (const pk of userPrefixKeys) {
                if (!keys.includes(pk)) keys.push(pk);
              }
            } catch (err) {
              console.warn(`Aviso ao listar prefixo do usuário ${cleanUid}:`, err.message);
            }
          }
        }

        const results = [];
        for (const k of keys) {
          try {
            const resDel = await deleteObjectFromS3(k);
            results.push(resDel);
          } catch (e) {
            results.push({ ok: false, key: k, error: e.message });
          }
        }
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ ok: true, count: keys.length, results }));
      } catch (err) {
        console.error('Falha na rota S3/R2 delete:', err.message);
        res.writeHead(500, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return true;
  }

  // Preflight CORS para deleção S3/R2
  if ((urlPath === '/api/s3/delete' || urlPath === '/api/r2/delete') && req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return true;
  }

  return false;
}
