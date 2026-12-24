# File Share

[English](#english)

휴대폰에 있는 사진을 PC로, PC에 있는 링크를 휴대폰으로 옮길 때 쓰는 파일·텍스트 공유 서비스입니다. 내 서버에 Docker로 설치하고 데이터는 폴더 하나에 모아 둡니다.

<p>
<img src="docs/home.png" width="250" alt="사진 썸네일과 문서 아이콘이 보이는 보내기 화면">
<img src="docs/sent.png" width="250" alt="한글 코드와 영어 코드, QR 코드가 나온 화면">
<img src="docs/receive.png" width="250" alt="한글 코드를 칸마다 입력한 화면">
</p>

## 쓰는 방법

내 기기끼리는 코드가 필요 없습니다. 휴대폰과 PC에서 같은 관리자 비밀번호로 한 번씩 로그인해 두면 한쪽에서 보낸 항목이 5초 안에 다른 쪽 목록에도 뜹니다.

다른 사람에게 줄 때는 코드를 불러 주세요. 공유할 때마다 `빨간 고래 우산` 같은 한글 코드와 `moon fish` 같은 영어 코드가 함께 나오는데 어느 쪽을 입력해도 열립니다. 대소문자나 띄어쓰기는 틀려도 되고 `o`를 `0`으로 잘못 쳐도 알아서 고칩니다. 옆에 있는 사람이라면 QR 코드를 찍게 하는 편이 빠릅니다.

업로드 비밀번호를 받은 사람이나 로그인하지 않은 사람이 보낸 항목은 관리자 화면에 따로 모입니다. 관리자는 비밀번호가 걸린 항목까지 모두 열고 지울 수 있습니다. 설정도 관리자 화면에서 바꿉니다.

그 밖에 이런 기능이 있습니다.

- 여러 파일을 보내고 ZIP 하나로 한번에 받거나 파일별로 받기
- 보내기 전에 사진은 썸네일로, 문서는 프로그램별 아이콘으로 확인하기
- 올리거나 받다가 연결이 끊기면 멈춘 곳부터 잇기. 받을 때는 브라우저의 다운로드 목록에서 다시 시작합니다.
- 만료 시간, 비밀번호, 받을 수 있는 횟수 정하기
- PC 화면에 파일을 끌어다 놓거나 `Ctrl+V`로 붙여 넣기
- 한국어와 영어, 시스템 설정을 따르는 다크 모드

> [!IMPORTANT]
> 리버스 프록시 등을 통한 HTTPS가 필요합니다. HTTP로도 열리지만 비밀번호와 파일이 암호화되지 않은 채 오가고, 앱 설치와 휴대폰 공유 메뉴도 쓸 수 없습니다.

## 설치

Docker만 있으면 됩니다. 이미지는 [Docker Hub](https://hub.docker.com/r/huiya/file-share)에서 받으며 amd64와 arm64를 지원합니다.

빈 폴더를 만들고 그 안에서 실행하세요.

```sh
curl -O https://raw.githubusercontent.com/dev-huiya/file-share/main/docker-compose.yml
docker compose up -d
docker compose logs file-share
```

Compose 없이 바로 띄울 수도 있습니다. 이때 로그는 `docker logs file-share`로 봅니다.

```sh
docker run -d --name file-share --restart unless-stopped -p 8080:8080 -v file-share-data:/data huiya/file-share
```

로그에 셋업 링크가 나옵니다. 아직 안 보이면 몇 초 뒤에 로그를 다시 확인하세요.

```
http://localhost:8080/setup#XJ6T-XKM4
```

링크를 열어 관리자 비밀번호와 업로드 권한, 용량 한도를 정하면 끝납니다. 다른 기기에서 열 때는 `localhost`를 서버 주소로 바꾸세요. 셋업 코드는 설정을 마치면 못 쓰게 되고, 그 전에 서버를 다시 시작하면 새 코드가 나옵니다.

비밀번호는 환경변수로 받지 않습니다. `/data`에는 해시만 남습니다.

### 업데이트

```sh
docker compose pull
docker compose up -d
```

`latest`는 늘 최신 버전입니다. 버전을 고정하려면 `docker-compose.yml`의 이미지를 `huiya/file-share:0.1`이나 `huiya/file-share:0.1.0`처럼 적으세요. `0.1`로 적으면 0.1.x 안에서만 올라갑니다.

### 저장 위치

기본값은 `file-share-data`라는 named volume입니다. 폴더에 저장하려면 `docker-compose.yml`의 볼륨을 `./data:/data`로 바꾸고, 폴더 소유자가 1000번이 아니면 `PUID`와 `PGID`를 맞추세요.

DB와 파일이 모두 `/data`에 있어서 컨테이너를 멈추고 통째로 복사하면 백업이 됩니다. SQLite를 쓰므로 SMB나 NFS 위에는 두지 마세요.

## HTTPS 연결

인증서 발급까지 맡기려면 Caddy가 간단합니다.

```
share.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

nginx라면 이렇게 설정합니다. 파일을 16MB씩 나눠 올리므로 본문 크기 제한은 20MB면 충분합니다.

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    client_max_body_size 20m;
    proxy_request_buffering off;
    proxy_buffering off;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

`docker-compose.yml` 옆에 `.env` 파일을 만들어 주소와 프록시 대역을 적고 컨테이너를 다시 띄웁니다.

```sh
BASE_URL=https://share.example.com
TRUSTED_PROXIES=172.16.0.0/12
```

프록시가 같은 서버에 있다면 `docker-compose.yml`의 포트도 `127.0.0.1:8080:8080`으로 꼭 바꾸세요. 그대로 두면 프록시를 건너뛰고 HTTP로 들어와 IP를 속이고 코드 입력 제한을 피할 수 있습니다.

## 앱으로 설치

HTTPS로 접속했을 때만 됩니다.

- Android와 PC의 Chrome, Edge에서는 첫 화면이나 설정에 있는 `설치` 버튼을 누르세요. Android는 설치하고 나면 다른 앱의 공유 메뉴에 이 앱이 나옵니다.
- iPhone과 iPad에서는 Safari의 공유 버튼을 눌러 `홈 화면에 추가`를 고르세요. iOS가 지원하지 않아 공유 메뉴에는 나오지 않습니다.

## 환경변수

전부 비워 둬도 동작합니다. 만료 기간과 용량, 업로드 비밀번호는 로그인한 뒤 관리자 화면의 설정에서 바꿉니다.

| 이름 | 기본값 | 설명 |
|---|---|---|
| `BASE_URL` | 접속한 주소 | 링크와 QR 코드에 넣을 주소 |
| `TRUSTED_PROXIES` | 없음 | 리버스 프록시의 IP나 CIDR. 여러 개면 쉼표로 구분합니다. 프록시를 쓰면서 비워 두면 방문자가 모두 같은 IP로 보여 한 사람의 입력 실패로 전부 막힐 수 있습니다. |
| `TRUSTED_PROXY_HOPS` | `1` | 앱 앞에 겹쳐 있는 프록시 수. 예를 들어 Cloudflare 뒤에 nginx를 두면 2입니다. 실제보다 크게 적으면 방문자가 IP를 속일 수 있습니다. |
| `PUID`, `PGID` | `1000` | `/data`를 소유할 사용자와 그룹 |
| `PORT` | `8080` | 컨테이너 안에서 쓰는 포트 |
| `LOG_LEVEL` | `info` | 로그를 얼마나 남길지. `debug`, `info`, `warn`, `error` |

## 접속이 안 될 때

먼저 로그를 보세요.

```sh
docker compose logs --tail 100 file-share
```

| 로그 | 뜻 |
|---|---|
| `ERROR could not start` | 켜지 못했습니다. 바로 뒤에 까닭이 나옵니다. |
| `ready`는 있는데 접속해도 `request`가 안 나옴 | 요청이 앱까지 오지 않았습니다. `network` 줄의 `addresses`가 프록시와 같은 도커 네트워크인지 확인하세요. |
| `WARN network changed` | 켜져 있는 동안 도커 네트워크가 끊기거나 바뀌었습니다. 1분마다 확인합니다. |
| `WARN X-Forwarded-For ignored` | `TRUSTED_PROXIES`에 프록시 주소가 없습니다. `peer`가 내 프록시라면 그 주소나 대역을 넣으세요. |
| `WARN request`, `ERROR request` | 요청이 거절됐거나 실패했습니다. `error`에 까닭이, `ip`에 방문자 주소가 나옵니다. |

목록 새로고침이나 상태 확인처럼 되풀이되는 요청은 실패했을 때만 남습니다. 전부 보려면 `LOG_LEVEL=debug`로 바꾸세요. 셋업 코드를 빼면 비밀번호와 받기 코드, 파일 이름, 내용은 로그에 남지 않고, 공유 주소는 앞 6자만 나옵니다. 방문자의 IP는 남습니다.

## 관리자 비밀번호를 잊었다면

```sh
docker compose exec file-share reset-password
docker compose restart
docker compose logs --tail 20 file-share
```

파일과 설정은 그대로 두고 관리자 비밀번호만 지웁니다. 로그에 나온 새 셋업 코드로 다시 정하세요.

## 코드는 얼마나 안전한가요

외우기 쉬운 만큼 짧아서 영어 코드는 약 33만 가지, 한글 코드는 약 628만 가지입니다. 무작위로 찍어 맞히지 못하도록 입력 실패는 IP마다 10분에 10번, 서버 전체로 1시간에 200번까지만 받습니다. 서버 전체 제한에 걸려도 링크와 QR 코드, 로그인한 기기는 그대로 쓸 수 있습니다.

남이 보면 곤란한 파일에는 비밀번호를 따로 거세요.

## 개발

Node.js 24 이상이 필요합니다.

```sh
npm install
npm run dev:server
npm run dev:web
```

두 서버는 터미널을 나눠 실행하고, 로그에 나온 셋업 링크의 포트를 5173으로 바꿔 엽니다.

```sh
npm test
npx playwright install chromium
npm run build
npm run test:e2e
```

`npm test`는 서버를, `npm run test:e2e`는 브라우저 화면을 검사합니다.

소스에서 이미지를 만들어 띄우려면 이렇게 합니다.

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

### 배포

`main`에는 PR로만 병합하며 테스트를 통과해야 합니다. 병합하면 새 버전이 Docker Hub에 올라가고 GitHub 릴리스가 생깁니다. 버전은 패치 번호가 하나 오르고, PR에 `minor`나 `major` 라벨을 붙이면 해당 자리가 오릅니다. 문서만 고친 PR은 새 버전을 만들지 않습니다.

## 라이선스

[AGPL-3.0](LICENSE)입니다. 코드를 고쳐 네트워크로 서비스한다면 이용자에게 고친 소스를 제공해야 합니다. 화면 아래의 소스 코드 링크는 `package.json`의 `homepage` 주소를 쓰므로, 고친 버전을 서비스할 때는 고친 소스가 있는 주소로 바꾸세요.

영어 코드 단어 일부는 [EFF Diceware 단어 목록](https://www.eff.org/dice)에서 골랐습니다. 이 목록은 CC BY로 배포됩니다.

## English

A self-hosted service for moving files and text between your phone and computer. The app itself is available in English and Korean.

Every share gets an English code (`moon fish`) and a Korean code (`빨간 고래 우산`); either one opens it. There is also a QR code and a link. Devices logged in with the admin password see each other's items right away, with no code to type. Items sent by anyone else are listed on the admin page, where the admin can open and delete all of them, including password-protected ones.

**HTTPS is required, for example through a reverse proxy.** Plain HTTP works for a quick look, but passwords and files are not encrypted, and installing the app (PWA) and the phone share menu are unavailable.

```sh
curl -O https://raw.githubusercontent.com/dev-huiya/file-share/main/docker-compose.yml
docker compose up -d
docker compose logs file-share
```

The image is [huiya/file-share](https://hub.docker.com/r/huiya/file-share) on Docker Hub, for amd64 and arm64. To update, run `docker compose pull` and `docker compose up -d`.

Open the setup link from the log (`…/setup#code`) to choose the admin password, who can send, and the limits. Passwords are never read from environment variables. If you forget the admin password, run `docker compose exec file-share reset-password`, restart, and use the new setup code. Files and settings are kept.

Set `BASE_URL` to your HTTPS address, and `TRUSTED_PROXIES` to your proxy's IP or CIDR; otherwise all visitors share one rate limit. Publish the port as `127.0.0.1:8080:8080` so nobody can bypass the proxy and fake their IP. If proxies are chained, set `TRUSTED_PROXY_HOPS` to how many there are. Uploads are sent in 16 MB pieces, so a 20 MB body limit is enough. If the site does not open, check `docker compose logs file-share`: `could not start` gives the reason, and `ready` without any `request` lines means the proxy cannot reach the app, so compare the `network` line with your proxy's Docker network. Set `LOG_LEVEL=debug` for more detail. Everything is stored in `/data`; avoid putting it on SMB or NFS because it holds a SQLite database.

Licensed under [AGPL-3.0](LICENSE). If you run a modified version as a network service, you must offer its source to its users. The source link at the bottom of the app uses `homepage` in `package.json`; point it at your modified source.
