const ROLES = Object.freeze({
  ADMIN: 'admin',
  USER: 'user',
});

const COOKIE_NAME = 'token';
const TOKEN_TTL = '7d';
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

module.exports = { ROLES, COOKIE_NAME, TOKEN_TTL, COOKIE_MAX_AGE };
