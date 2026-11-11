import { api, request } from './apiClient';

/** Reset Everything (Admin only): see backend/src/services/resetService.js. */
export const resetService = {
  options: () => request(api.get('/admin/reset')),
  preview: (scopes) =>
    request(api.get('/admin/reset/preview', { params: { scopes: scopes.join(',') } })),
  /** Downloads the backup file and returns the id the reset checks. */
  async backup(scopes) {
    const res = await api.get('/admin/reset/backup', {
      params: { scopes: scopes.join(',') },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jcb-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    return res.headers['x-backup-id'];
  },
  reset: (data) => request(api.post('/admin/reset', data)),
};
