import { useState } from 'react'

export default function LoginForm({ onLogin, isSubmitting, error }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    if (!username.trim() || !password) {
      return
    }
    onLogin(username.trim(), password)
  }

  return (
    <section className="login-card" aria-labelledby="login-heading">
      <h2 id="login-heading">Sign in</h2>
      <p className="muted">
        Use your Django account credentials (HTTP Basic Auth). Credentials are
        kept in memory only and cleared on logout or page refresh.
      </p>

      <form onSubmit={handleSubmit} className="login-form">
        <label htmlFor="username">
          Username
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={isSubmitting}
            required
          />
        </label>

        <label htmlFor="password">
          Password
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={isSubmitting}
            required
          />
        </label>

        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </section>
  )
}
