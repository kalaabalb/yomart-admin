export function storeConnectionStatus(state) {
  switch (state) {
    case 'online':
      return { label: 'Store and database connected', tone: 'online' };
    case 'warning':
      return { label: 'Store service available; database unavailable', tone: 'warning' };
    case 'offline':
      return { label: 'Store connection unavailable', tone: 'offline' };
    default:
      return { label: 'Checking store connection', tone: 'checking' };
  }
}
