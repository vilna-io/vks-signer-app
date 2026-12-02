export const validLogin = (value: string) => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(value)
export const validCode = (value: string) => /^[0-9]{6}$/u.test(value)
export const validPassword = (value: string) => Array.from(value).length >= 8 && Array.from(value).length <= 1024 && new TextEncoder().encode(value).length <= 4096
export const actionFailure = 'auth:actions.failure'
