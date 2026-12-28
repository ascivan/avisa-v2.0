import { describe, expect, it } from 'vitest';

import {
  LIMITES_CONFIG,
  validarBaseUrl,
  validarSession,
  validarUserId,
} from './extraccion.config';

describe('límites de configuración alineados con el backend', () => {
  it('declara los mismos máximos que lib/extraccion/config.ts', () => {
    expect(LIMITES_CONFIG).toEqual({
      baseUrl: 512,
      session: 64,
      apiKey: 512,
      clientId: 256,
      clientSecret: 512,
      refreshToken: 2048,
      userId: 320,
    });
  });
});

describe('validarBaseUrl', () => {
  it('acepta http/https válidos y vacío', () => {
    expect(validarBaseUrl('')).toBeNull();
    expect(validarBaseUrl('http://localhost:3000/api')).toBeNull();
    expect(validarBaseUrl('https://waha.example.com/api/')).toBeNull();
  });

  it('rechaza esquemas, credenciales, query, hash, espacios y longitud', () => {
    expect(validarBaseUrl('ftp://waha.example.com/api')).toMatch(/http/);
    expect(validarBaseUrl('http://user:pass@waha.example.com/api')).toMatch(/usuario/);
    expect(validarBaseUrl('http://waha.example.com/api?x=1')).toMatch(/query/);
    expect(validarBaseUrl('http://waha.example.com/api#frag')).toMatch(/query/);
    expect(validarBaseUrl('http://waha.example.com/a b')).toMatch(/espacios/);
    expect(validarBaseUrl('no es url')).not.toBeNull();
    expect(validarBaseUrl(`https://waha.example.com/${'a'.repeat(512)}`)).toMatch(/512/);
  });
});

describe('validarSession', () => {
  it('acepta el patrón del backend y rechaza caracteres o longitud inválidos', () => {
    expect(validarSession('')).toBeNull();
    expect(validarSession('default')).toBeNull();
    expect(validarSession('mi_sesion-1')).toBeNull();
    expect(validarSession('a'.repeat(64))).toBeNull();
    expect(validarSession('a'.repeat(65))).toMatch(/64/);
    expect(validarSession('con espacio')).not.toBeNull();
    expect(validarSession('a/b')).not.toBeNull();
  });
});

describe('validarUserId', () => {
  it('acepta me, correos y vacío; rechaza formatos y longitud inválidos', () => {
    expect(validarUserId('')).toBeNull();
    expect(validarUserId('me')).toBeNull();
    expect(validarUserId('juan@ejemplo.gob.pe')).toBeNull();
    expect(validarUserId(`${'a'.repeat(314)}@x.com`)).toBeNull();
    expect(validarUserId(`${'a'.repeat(315)}@x.com`)).toMatch(/320/);
    expect(validarUserId('juan')).not.toBeNull();
    expect(validarUserId('a@b')).not.toBeNull();
    expect(validarUserId('a b@c.com')).not.toBeNull();
  });
});
