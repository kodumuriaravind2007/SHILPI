import React from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import App from './App.jsx'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { installGlobalErrorHandlers } from './utils/telemetry'
import './index.css'

installGlobalErrorHandlers()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 10_000,
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <App />
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3500,
            className: 'toast-custom',
            style: {
              background: '#ffffff',
              color: '#202925',
              border: '1px solid #E3E5DF',
              borderRadius: '10px',
              boxShadow: '0 8px 24px rgba(32, 41, 37, 0.08)',
              fontFamily: 'Inter, sans-serif',
              fontSize: '13px',
              fontWeight: 600,
            },
          }}
        />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
