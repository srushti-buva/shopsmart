import api from '../services/api';

// Downloads the PDF invoice. It needs the login token, so a plain <a href> would not work.
export async function downloadInvoice(billId) {
  const res = await api.get(`/bills/${billId}/invoice`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `invoice-${billId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
