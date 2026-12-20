import React from 'react';
import { ToastProvider } from './components/Toast.jsx';
import { StaffPos } from './components/StaffPos.jsx';
import { CustomerMenuApp } from './views/CustomerMenuApp.jsx';

export default function App() {
  const path = window.location.pathname || '/';
  const match = path.match(/^\/order\/([^/]+)\/?$/);

  return (
    <ToastProvider>
      {match ? (
        <CustomerMenuApp tableNumber={decodeURIComponent(match[1])} />
      ) : (
        <StaffPos />
      )}
    </ToastProvider>
  );
}
