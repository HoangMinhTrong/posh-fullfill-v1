// Đồng hồ cho bảng điều khiển: Chrome hãm setTimeout của tab bị ẩn (chuỗi chờ nối nhau chỉ chạy
// 1 lần/phút), nhưng không hãm Worker → lister.js nhờ worker này đếm giờ để vẫn chạy khi bạn ở tab khác.
onmessage = (e) => { const { id, ms } = e.data; setTimeout(() => postMessage(id), ms) }
