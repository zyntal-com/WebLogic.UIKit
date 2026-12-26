// Gallery only: fills a dropzone with the gallery's own drawings, as if somebody had chosen them; and says what came out.
document.addEventListener('click', async ({ target }) => {
  const button = target.closest('[data-demo-fill]');
  if (!button) return;
  const input = document.getElementById(button.dataset.demoFill);
  const holder = new DataTransfer();
  const names = (button.dataset.names || '').split(' ');
  for (const [n, address] of button.dataset.pictures.split(' ').entries()) {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: picture.naturalWidth, height: picture.naturalHeight });
    canvas.getContext('2d').drawImage(picture, 0, 0);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
    holder.items.add(new File([blob], `${names[n] || address.split('/').pop().split('.')[0]}.jpg`, { type: 'image/jpeg' }));
  }
  input.files = holder.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
});
