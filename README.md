# Video hành trình

Trình biên tập bằng tiếng Việt cho máy chủ riêng. Hình và chuyển động được dựng từ tọa độ, thời gian và dữ liệu bản đồ đóng gói tại chỗ. Trình duyệt xem trước bằng Canvas. Node.js 24 dùng cùng mã dựng hình trong tiến trình riêng với Skia và FFmpeg để tạo MP4 H.264, 30 fps, không âm thanh và không watermark.

## Triển khai trên Ubuntu Server 22.04

Cần Docker Engine và plugin Docker Compose v2. [Hướng dẫn cài đặt Docker cho Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Đề xuất khởi đầu 4 vCPU, 4 GB RAM, 10 GB trống và theo dõi dung lượng khi xuất nhiều video. Không cần GPU, khóa API bản đồ hoặc dịch vụ cơ sở dữ liệu ngoài. Tìm kiếm trực tuyến là tùy chọn.

### 1. Chạy dịch vụ HTTP

Cổng 1234 trên máy chạy Docker phải còn trống. Cấu hình mặc định HOST_IP=0.0.0.0 lắng nghe trên mọi giao diện IPv4, kể cả IP công cộng nếu có. Chỉ cho phép truy cập từ mạng tin cậy và máy chạy tunnel. Đổi mật khẩu mặc định trước khi mở truy cập từ bên ngoài. Trong lần cài đầu tiên, chạy các lệnh sau.

```sh
git clone https://github.com/ndhieuops/Travel-recap.git
cd Travel-recap
docker compose up -d --build
docker compose ps
curl --fail http://127.0.0.1:1234/healthz
ip -br -4 addr
```

Với bản đã clone, chạy trong thư mục Travel-recap.

```sh
git pull --ff-only origin main
docker compose up -d --build
```

Truy cập bằng IP LAN thực của máy chạy Docker, ví dụ **http://10.10.0.11:1234**. Giá trị 0.0.0.0 chỉ dùng để lắng nghe, không gán IP mới cho máy chủ. Nếu dùng máy ảo hoặc NAT, kiểm tra IP và chuyển tiếp cổng đến máy chạy Docker. Tệp .env được theo dõi trong Git chỉ chứa cấu hình công khai. Cổng nội bộ container là 8080. Không cần Nginx, chứng chỉ hay tạo mạng Docker thủ công. Để thay IP hoặc cổng mà không thay đổi tệp trong Git, đặt cả hai biến vào .env.local và chạy `docker compose --env-file .env.local up -d --build`. Không lưu bí mật trong .env.

Nếu gặp lỗi `cannot assign requested address` với bản cũ đã build xong, chạy các lệnh sau trong thư mục dự án. Dữ liệu trong volume vẫn được giữ nguyên.

```sh
git pull --ff-only origin main
HOST_IP=0.0.0.0 docker compose up -d --no-build --force-recreate --wait
curl --fail http://127.0.0.1:1234/healthz
```

Để giới hạn vào đúng một giao diện, đặt HOST_IP trong .env.local bằng địa chỉ thực có trong kết quả `ip -br -4 addr` của máy chạy Docker. Xem cấu hình hiệu lực bằng `docker compose --env-file .env.local config`. Biến môi trường do shell đặt có ưu tiên cao hơn tệp .env.

### 2. Đăng nhập lần đầu và Cloudflare

Trên cơ sở dữ liệu trống, ứng dụng tự tạo **admin / admin**. Đăng nhập từ mạng tin cậy và đổi mật khẩu ngay trước khi cho phép người khác truy cập. Chỉ sau khi đặt mật khẩu riêng từ 10 ký tự mới có thể vào trình biên tập. Khi cập nhật hoặc khởi động lại, tài khoản và mật khẩu đã có vẫn được giữ nguyên.

Ứng dụng phục vụ HTTP. Nếu dùng Cloudflare Tunnel, đặt dịch vụ gốc của hostname thành `http://10.10.0.11:1234` khi máy chạy tunnel có thể kết nối IP này. Cloudflare xử lý HTTPS của tên miền. Truy cập trực tiếp bằng HTTP trong LAN không mã hóa mật khẩu, cookie hoặc dữ liệu. Giới hạn cổng này cho LAN tin cậy và máy chạy tunnel, không chuyển tiếp ra Internet.


### 3. Quản trị và sử dụng

- Bấm avatar ở góc trên bên phải để quản lý tài khoản. Khi mất quyền truy cập, người có quyền máy chủ chạy `docker compose exec voyage node server/admin.js admin --reset` để đặt lại và thu hồi các phiên cũ.
- Vào **Quản lý tài khoản → Tạo tài khoản**. Tên gồm 3–40 ký tự chữ Latin không dấu, số, dấu gạch ngang, gạch dưới hoặc chấm. Mật khẩu dài 10–128 ký tự. Quản trị viên có thể khóa, mở khóa và cấp lại mật khẩu thành viên. Không có đăng ký công khai. Mỗi tài khoản chỉ truy cập dự án và tệp xuất của chính mình.
- Mở **Dự án** để tạo mới, dùng mẫu Việt Nam hoặc lưu bản sao. Bấm tên để đổi tên, bấm **Lưu** để lưu lên máy chủ. Nếu hai cửa sổ sửa cùng dự án, phiên bản cũ bị chặn ghi đè và có thể lưu thành bản sao.
- Thêm điểm bằng tên thành phố, mã sân bay IATA hoặc ghim trên bản đồ. Kéo thả để sắp xếp hoặc dùng dấu ba chấm để di chuyển, đổi tên và xóa. Chọn phương tiện giữa hai điểm để chỉnh loại, màu và thời lượng. Có 13 phương tiện và hình thức di chuyển. Chọn một trong 24 màu hoặc bấm mã màu để tự chọn. Khi đi nhiều lần giữa cùng hai tọa độ, từng lượt có một đường cong riêng. Chiều về nằm bên đối diện. Màu đã lưu được giữ nguyên.
- **Bản đồ** có bốn kiểu nền, ba kiểu nhãn, tùy chọn ẩn nhãn và quốc kỳ. **Hiệu ứng** điều chỉnh tốc độ, địa cầu, camera và thống kê. Nút phát hoặc phím cách xem trước. Kéo thanh thời gian để tua. Trên trình duyệt hỗ trợ Web Worker và OffscreenCanvas, ứng dụng dựng trước nền bản đồ trên luồng riêng. Bộ đệm chỉ giữ một số khung nền gần vị trí đang phát. Độ phân giải xem trước thay đổi theo kích thước màn hình. Video xuất trên máy chủ luôn dùng độ phân giải đã chọn và 30 fps.
- Bấm phương tiện giữa hai điểm, nhập số giây, phút, giờ hoặc số khung hình thực tế ở tốc độ hiện tại. Có thể dùng cùng thời gian cho tất cả các chặng. Nếu đổi tốc độ sau đó, thời gian sẽ thay đổi theo. Không đặt trần thời lượng chặng, tổng số khung hình hoặc thời gian chạy tiến trình dựng.
- Xuất vuông 1080×1080, ngang 1920×1080 hoặc dọc 1080×1920. Tệp giữ khoảng 1 giờ, tải về trước khi khởi động lại dịch vụ. Tối đa 100 dự án mỗi tài khoản, 50 điểm mỗi dự án, 30 yêu cầu xuất mỗi giờ cho một người. Một tiến trình dựng mỗi lần, hàng đợi tối đa 12 việc kể cả việc đang chạy. Mỗi người có tối đa một việc chờ hoặc đang chạy.

### 4. Tìm thêm địa điểm qua Internet

- Vào **Thêm địa điểm** hoặc **Sửa địa điểm**. Khi gõ, ứng dụng gợi ý từ danh mục nội bộ. Nhấn **Enter** hoặc **Tìm trên Internet** để gửi từ khóa tới [Photon](https://github.com/komoot/photon) và tìm trên dữ liệu [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Có thể thêm thành phố hoặc quốc gia để phân biệt các địa danh trùng tên, ví dụ `Tour Eiffel, Paris`.
- Trong **Ghim trên bản đồ**, chạm một vị trí rồi chọn **Tìm quanh điểm ghim**. Máy chủ gửi tọa độ ghim để tìm tối đa 10 kết quả trong phạm vi 5 km. Chọn một kết quả để dùng tọa độ của địa danh đó. Để giữ đúng tọa độ ghim, tự nhập tên và bấm **Chọn**.
- Các tìm kiếm trực tuyến chỉ chuyển từ khóa hoặc tọa độ đã chọn. Máy chủ không gửi toàn bộ lộ trình hoặc thông tin đăng nhập. Tên, mã quốc gia (khi có) và tọa độ được giữ trong dự án khi lưu. Xem trước và xuất video vẫn chạy ngoại tuyến. Đây là tra cứu địa điểm, lớp nền đường và nhãn nền vẫn được đóng gói tại chỗ.
- Compose ưu tiên IPv4 khi phân giải DNS. Container cần truy cập DNS và HTTPS đi ra tới `photon.komoot.io` trên cổng 443. Không phải mở thêm cổng vào hoặc cấu hình HTTPS cho web nội bộ. Kiểm tra từ container bằng lệnh dưới đây.

```sh
docker compose exec voyage node -e 'const base=process.env.PHOTON_URL.replace(/\/+$/, ""); fetch(base+"/api?q=Paris&limit=1", {signal:AbortSignal.timeout(8000)}).then(async r=>{if(!r.ok)throw Error("HTTP "+r.status); console.log((await r.json()).features[0]?.properties.name)})'
```

Dịch vụ Photon công cộng chỉ phù hợp cho tra cứu thỉnh thoảng. Với nhu cầu thường xuyên hoặc nhiều người dùng, vận hành [Photon riêng](https://github.com/komoot/photon#installation) và đặt `PHOTON_URL` trong .env.local thành URL gốc của máy chủ đó, sau đó chạy `docker compose --env-file .env.local up -d`. Giới hạn ứng dụng là 12 yêu cầu trực tuyến mỗi phút cho mỗi tài khoản. Máy chủ gộp truy vấn trùng, lưu tạm tối đa 500 kết quả truy vấn trong RAM (24 giờ cho kết quả có dữ liệu, 5 phút cho kết quả trống) và chờ tối đa 8 giây mỗi lần. Nếu dịch vụ gặp sự cố, vẫn có thể tìm nội bộ hoặc ghim thủ công.

### 5. Vận hành

SQLite ở /app/storage/voyage.sqlite trong volume voyage_data. Dùng một bản sao dịch vụ. Hàng đợi và tệp MP4 chỉ là tạm thời. Tài khoản và dự án tồn tại qua các lần build và tạo lại container. Trước khi nâng cấp, chờ dựng xong và sao lưu. Không dùng docker compose down -v nếu muốn giữ dữ liệu.

```sh
umask 077
docker compose stop voyage
docker compose cp voyage:/app/storage ./backup-$(date +%Y%m%d-%H%M%S)
docker compose up -d --build
docker compose logs --tail 100 voyage
```

Bản sao lưu cần được bảo vệ vì chứa thông tin tài khoản và phiên. Video dài cần thêm thời gian xử lý và dung lượng ổ đĩa. Có thể hủy tác vụ ngay trong hộp thoại xuất. Nếu build trong mạng có CA nội bộ, dùng BuildKit secret tùy chọn `docker build --secret id=ca,src=/duong-dan/ca.pem -t travel-recap-voyage .` và khởi động cùng image đã build. Không tắt xác minh TLS.

## Phát triển và kiểm thử

Cài Node.js 24, FFmpeg có libx264 và Chromium cho kiểm thử giao diện. Từ thư mục gốc dự án chạy các lệnh sau.

```sh
npm ci
npm test
CHROMIUM_PATH=/usr/bin/chromium npm run test:ui
npm run dev
```

Dùng cổng 8080 mặc định hoặc đặt PORT. Bản dev dùng HTTP và Vite, chỉ dành cho mạng phát triển tin cậy. Để chạy bản đã biên dịch dùng `npm run build && npm start`. DATA_DIR mặc định là storage. Dữ liệu dev tách khỏi volume sản xuất.

- Kiểm tra Haversine với bán kính trung bình 6371,0088 km bằng một phép tính độc lập từ tích vô hướng của hai vectơ đơn vị. Kiểm tra điểm trùng, đối cực, qua kinh tuyến 180°, phép chiếu ngược và tính liên tục camera. Tổng quãng đường là tổng khoảng cách đường chim bay. Điểm trùng tọa độ chỉ được tính một lần trong số điểm đến.
- Mỗi chặng là một đường Bézier bậc hai. Vị trí phương tiện, hướng tiếp tuyến và phần đường đã đi được tính theo thời gian. Số khung hình mỗi chặng bằng max(1, round(30 × thời lượng gốc / tốc độ)). Cộng số nguyên này cho các chặng, thêm 66 khung hình khi có địa cầu và 84 khung hình cho thống kê hoặc 18 cho kết thúc ngắn. Kiểm tra tệp thực bằng lệnh dưới đây.

```sh
ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=width,height,r_frame_rate,nb_read_frames,duration -of json video.mp4
```

Dùng `CHROMIUM_PATH=/usr/bin/chromium BENCHMARK_PREVIEW=1 npm run test:ui` để đo tốc độ vẽ hành trình mẫu trong Chromium. Kết quả gồm fps trung bình, phân vị 95 và khoảng cách lớn nhất giữa hai lần vẽ, số lần cách nhau trên 50 ms. Khi so sánh, sử dụng cùng trình duyệt và thiết bị.

Chạy `node tests/long-export.mjs` để xuất và kiểm chứng chuyến bay 185 giây, tổng cộng 190 giây và 5.700 khung hình.

## Dữ liệu và giới hạn

Đây là công cụ minh họa hành trình. Các tuyến đường nền gồm đường thực tổng quát hóa và một số đường nhánh, ô phố minh họa cố định theo tọa độ ở mức zoom gần. Các chặng không bám mạng đường bộ. Điểm ghim tay không tự xác định quốc gia nên không cộng vào số quốc gia nếu không có mã nước. Do tỉ lệ dữ liệu gốc, nền không có chi tiết chính xác đến từng địa chỉ. Danh mục địa điểm là ảnh chụp dữ liệu tại thời điểm build, có thể chưa có một số địa danh mới.

- [Natural Earth](https://www.naturalearthdata.com/) 1:10m, phạm vi công cộng. Biên giới, đường bộ, sông, hồ và đô thị được giản lược và chuyển sang TopoJSON.
- [GeoNames](https://www.geonames.org/) qua all-the-cities 3.1.0, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Dữ liệu được lọc, làm tròn tọa độ và Việt hóa một số tên. Duy trì ghi công khi phân phối lại dữ liệu.
- [OurAirports](https://ourairports.com/data/) dữ liệu sân bay công cộng. Lọc theo mã IATA hoặc hoạt động thương mại.
- Lớp địa hình xử lý từ shadedrelief.jpg của basemap-data 2.0.0, xem public/map/LICENSE.txt. Quốc kỳ từ flag-icons, xem public/map/flags-license.txt. Font Be Vietnam Pro theo public/fonts/OFL.txt, Inter theo SIL OFL qua Fontsource.
- tools/maps.sh và tools/maps.py dùng khi chuẩn bị dữ liệu từ nguồn. Các tệp cần thiết đã có trong public/map và data, không phải chạy lại khi triển khai. Không sử dụng tile, logo hoặc tài nguyên độc quyền của Google Maps hay mult.dev.
