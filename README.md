# ICKOA — 재인도 첸나이 한인회 웹 플랫폼

남인도 한인사회의 디지털 허브를 위한 **Next.js 풀스택** 커뮤니티 플랫폼입니다.

## 실행

```bash
npm install
npm run db:setup    # DB 생성 + 시드 데이터
npm run dev
```

- 사이트: http://localhost:3700
- Health Check: http://localhost:3700/api/health

### 한인회보 문서 등록 및 수정

관리자 한인회보 메뉴에서 PDF, DOC, DOCX 중 한 파일을 선택하거나 끌어다 놓습니다. PDF는 최대 200MB까지 분할 전송합니다. Word 문서와 표지 이미지는 함께 전송하므로 합계 25MB 이내로 준비하세요. Word 문서는 서버에서 PDF로 변환한 후 PDF만 보관합니다. 변환한 PDF의 크기도 25MB 이하여야 하며, 글꼴에 따라 줄바꿈이 달라질 수 있습니다.

Docker 실행 이미지에는 LibreOffice Writer, Poppler, 한글 글꼴이 포함됩니다. 로컬에서 Word 변환을 사용하려면 LibreOffice를 설치하고 필요한 경우 `LIBREOFFICE_PATH`에 `soffice` 실행 파일의 경로를 지정합니다. PDF를 직접 등록할 때는 LibreOffice가 필요 없습니다.

직접 등록한 표지가 없으면 서버에서 Poppler로 PDF 첫 페이지를 WebP로 변환합니다. 기존 회보는 처음 표지를 요청할 때 한 번 변환하며, 생성한 파일은 업로드 볼륨의 `.magazine-covers` 폴더에 보관합니다. 기본 로컬 환경에서는 `.next/cache/.magazine-covers`에 저장합니다. 로컬에서는 `poppler-utils`를 설치하거나 `PDFTOPPM_PATH`에 `pdftoppm` 실행 파일 경로를 지정하세요. 표지 생성이 실패해도 원본 PDF를 열거나 다운로드할 수 있습니다.

목록의 **수정** 또는 상세 화면의 **수정하기**를 누르면 기존 정보를 변경할 수 있습니다. 호수를 변경하면 공개 주소도 새 호수에 맞춰 변경됩니다. 표지 이미지 URL을 지우고 저장하면 PDF 첫 페이지가 표지가 됩니다.

### 회귀 테스트

Node.js 22에서 `npm test`를 실행하면 행사 시간 변환과 DB 점검 스크립트를 검사합니다.

PostgreSQL 통합 테스트에는 `127.0.0.1`의 별도 `ickoa_test` 데이터베이스를 사용합니다. 빈 테스트 DB에만 마이그레이션을 적용하고 시드 데이터는 넣지 않습니다. 해당 DB의 접속 주소를 `TEST_DATABASE_URL` 환경 변수로 지정한 뒤 `npm test`를 실행하면 행사 등록, QR 동시 체크인, 갤러리 표지, 앨범 및 회보 공개 설정도 검사합니다. 이 변수를 생략하면 통합 테스트를 건너뜁니다.

### 테스트 계정

| 역할 | 로그인 | Password |
|------|--------|----------|
| Root Admin (관리자 페이지) | 아이디 `root` | admin123 |
| Member (일반 로그인) | member@ickoa.org | member1234 |

## 기술 스택

| 영역 | 기술 |
|------|------|
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript, Tailwind CSS, Framer Motion |
| Database | SQLite (개발) / PostgreSQL (운영, docker-compose 제공) |
| ORM | Prisma 6 |
| Auth | Auth.js — Email, Google, Kakao, Naver |
| Storage | AWS S3 (미설정 시 로컬 `/public/uploads`) |
| Maps | Google Maps API (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`) |
| Push | Firebase Admin SDK (환경변수 설정 시) |

## 프로젝트 구조

```
src/
├── app/                  # 페이지 + API Routes
│   ├── admin/            # CMS (뉴스, 행사, 회원, 신고, QR 체크인)
│   ├── api/              # REST API
│   ├── community/        # 게시판 CRUD
│   ├── business/         # 기업 디렉토리 + 지도
│   ├── events/           # 행사 + QR 참가
│   └── ...
├── actions/              # Server Actions
├── components/
├── lib/                  # prisma, auth, s3, firebase
└── prisma/               # 스키마 + 시드
```

## 구현 현황

### 완료
- [x] Prisma DB 스키마 (User, News, Business, Post, Event, Club, Guide 등)
- [x] Auth.js 인증 (Email + Google/Kakao/Naver OAuth)
- [x] API Routes + Server Actions CRUD
- [x] 커뮤니티 (게시판, 댓글, 좋아요, 신고)
- [x] 행사 등록/참가/QR 체크인
- [x] 관리자 CMS (Super/Content/Community/Event Admin)
- [x] Google Maps 연동 (API Key 설정 시)
- [x] AWS S3 파일 업로드 (미설정 시 로컬 저장)
- [x] Firebase 푸시 알림 (환경변수 설정 시)
- [x] 한/영 i18n, 다크모드, SEO

## 환경 변수

`.env.example` 참고. OAuth/Maps/S3/Firebase는 선택 사항입니다.

```bash
cp .env.example .env
```

## PostgreSQL (운영)

```bash
docker compose up -d
# .env에 DATABASE_URL을 설정한 후
# DATABASE_URL="postgresql://ickoa:ickoa@localhost:5432/ickoa"
npm run db:setup
```

## 관리자 권한

| 역할 | 권한 |
|------|------|
| SUPER_ADMIN | 전체 시스템 |
| CONTENT_ADMIN | 뉴스, 배너, 가이드 |
| COMMUNITY_ADMIN | 게시글, 신고 |
| EVENT_ADMIN | 행사, QR 체크인 |

Admin: http://localhost:3700/admin (관리자 로그인 필요)


## DB 마이그레이션과 결제 웹훅

빈 PostgreSQL DB는 `npx prisma migrate deploy`로 초기화합니다. Railway의 시작 스크립트도 이 명령을 실행합니다.

기존 `db push` 방식으로 만든 DB는 먼저 백업하고 복제 DB에서 현재 스키마와 기준 마이그레이션의 차이를 확인합니다. 기준과 일치하는 기존 DB에 한해 `npx prisma migrate resolve --applied 202611300001_baseline`을 한 번 실행한 뒤 `npx prisma migrate deploy`를 실행합니다. 기준과 차이가 있으면 기존 스키마 차이를 먼저 검토해야 합니다. 두 번째 마이그레이션은 누락된 분류를 생성하고, 삭제된 사용자를 가리키는 기업은 미지정 상태로 전환합니다.

Razorpay 대시보드에서 `/api/donations/webhook` 경로를 등록하고 `payment.captured` 이벤트를 선택합니다. 해당 웹훅의 비밀값을 배포 환경의 `RAZORPAY_WEBHOOK_SECRET`에 설정합니다. 기존 `pending` 결제는 Razorpay 거래 내역과 대조합니다.


## 모바일 앱과 알림

휴대폰 브라우저에서 HTTPS 주소로 접속한 후 앱을 설치합니다. iPhone·iPad는 iOS·iPadOS 16.4 이상에서 홈 화면에 추가한 앱을 열고, 로그인한 뒤 **내 정보 → 모바일 알림**에서 권한을 허용합니다. Android에서는 설치 버튼이나 브라우저의 설치 메뉴를 사용할 수 있습니다.

배포 전에 `npx web-push generate-vapid-keys`로 키를 한 번 생성합니다. Railway 웹 서비스에 `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT`(예: `mailto:admin@example.com`)를 설정하고 Prisma 마이그레이션을 실행합니다. 기존 기기의 구독을 유지하려면 배포마다 같은 키를 사용합니다.
