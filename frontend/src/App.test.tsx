import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import App from './App'

describe('App', () => {
  it('renders the application title', () => {
    expect(renderToStaticMarkup(<App />)).toContain('Последняя электричка')
  })
})
