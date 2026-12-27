# SnapQuote 개발 현황

- 기준: `chore/simplify-core` (2026-12-27)
- 검증: `pnpm test` 437 pass / 0 fail, `tsc --noEmit` 에러 0, `pnpm lint` 에러 0 (2026-12-27 로컬 실행)
- 테스트는 AI를 가짜로 대신해. 실제 생성은 OpenAI 크레딧이 있어야 되고, 2026-12-27에는 크레딧이 0이라 운영 `/api/generate`가 500이었어.
- 이 문서가 "지금 코드가 실제로 뭘 하는지"의 기준이야. 시장·가격 전략은 `MASTER_SPECIFICATION.md`를 봐.

---

## 1. 한눈에 보기

| 영역 | 상태 | 비고 |
|---|---|---|
| 견적 캡처 (사진·음성·텍스트) → AI 견적 | **운영에서 막힘** (AI 크레딧 0) | `/new-estimate`. Whisper 전사 + Gemini/OpenAI 생성 |
| 오프라인 저장·동기화 | 동작 | IndexedDB(`idb`) + LWW 동기화, single-flight 잠금 |
| PDF 미리보기·다운로드 | 동작 | 브라우저에서 `@react-pdf/renderer`로 생성 (서버 PDF 없음) |
| 이메일·SMS 발송 | 동작 | Resend, Twilio REST. 발신 주소는 `RESEND_FROM_EMAIL` |
| 고객 포털 `/q/[token]` | 동작 | 승인 / 수정 요청, 결제, 완료 보고서 보기 |
| 결제 링크 (Stripe Connect) | 동작 | 전액·계약금·직접 입력, 받은 금액 누적, 웹훅 정산 |
| 작업 완료 보고서 | 동작 | 사진 → AI가 견적 줄에 매칭 → 확정 → 잔금 링크 |
| 구독 요금제 (Stripe Billing) | 동작 | Free / Starter / Pro / Team, 월·연 |
| 사용량 한도 | 동작 | `usage_counters_monthly`, 초과 시 402 → 업그레이드 안내 |
| 팀 워크스페이스 | 동작 | 초대·역할, 공유 견적, 편집 세션(claim/heartbeat) |
| QuickBooks 인보이스 동기화 | 동작 | Pro·Team 전용, production 호스트만 |
| 추천(Referral) | 동작 | 토큰 발급·추적·보상 클레임 |
| 자동 후속 연락 (Auto-Pilot) | 꺼 둠 | `cron-scheduler`는 배포됨(2026-12-24), 스케줄은 손으로 켜야 함 (10장) |
| 앱 UI 다국어 | 거의 없음 | `lib/i18n.ts`(en/es/ko)는 프로필 언어 선택에만 쓰임. 나머지 UI는 영어 고정 |

---

## 2. 화면 (app/)

하단 탭(`components/bottom-nav.tsx`): Home `/`, Quotes(`/history`), New(`/new-estimate`), Auto(`/automation`), More.
More 메뉴(`components/more-menu.tsx`): Drafts, Clients, Team, Pricing, Profile, Feedback, 튜토리얼.

| 경로 | 하는 일 | 데이터 |
|---|---|---|
| `/` | 대시보드: 후속 연락 필요 목록, 초안 큐, 매출 차트, 퍼널 카드, 사용량 카드, 셋업 마법사, 빠른 견적 | IndexedDB + Supabase |
| `/landing` | 마케팅 랜딩, 무료 견적 위젯(`/api/public/parse-receipt`, `/api/public/capture-lead`) | 공개 |
| `/new-estimate` | 핵심 견적 작성기 (아래 3장) | IndexedDB + API |
| `/drafts` | 로컬 초안 목록, 가격 빠진 줄 표시, 이어서 작성 | IndexedDB만 |
| `/history` | 저장 견적 관리: 복제·수정본·발송 표시·결제 링크·인보이스 변환·CSV·QuickBooks·SMS·후속 메일·포털 링크·PDF·완료 보고서 | Supabase + API |
| `/clients` | 고객 목록·검색·편집, "다음 견적" 바로가기 | IndexedDB (견적 동기화 때 Supabase로) |
| `/automation` | 자동화 봇 토글, `job_queue` 최근 10건 | Supabase |
| `/profile` | 사업자 정보·로고·세금·PDF 템플릿·단가표·언어·추천·Stripe Connect 연결 | Supabase |
| `/pricing` | 요금제·결제·구독 포털, 가격 실험 offer | Stripe |
| `/team` | 멤버·초대·공유 견적 | Supabase |
| `/q/[token]` | 고객 포털 (서버 렌더, service role) | 공개 토큰 |
| `/payment-success` | 결제 완료 후 상태 폴링 | Stripe |
| `/login`, `/auth/callback` | 이메일 매직 링크, Google OAuth (비밀번호 없음) | Supabase Auth |
| `/quickbooks/callback` | QuickBooks OAuth 코드 교환 | Intuit |
| `/privacy`, `/terms` | 정적 문서 | - |

`/`, `/landing`, `/pricing`, `/privacy`, `/terms`, `/login`, `/auth/callback`, `/q/*`는 하단 탭을 숨긴다(`components/app-shell-wrapper.tsx`).

---

## 3. 핵심 흐름: 견적 만들기 (`app/new-estimate/page.tsx`)

1. **캡처**: 사진 / 음성 / 텍스트. 입력 언어 Auto·Spanish(Beta)·Korean·English, 결과는 영어 견적.
2. **음성 → 텍스트**: `/api/transcribe` (`whisper-1`). 오프라인이면 `pendingAudio`에 쌓았다가 온라인 때 전사.
3. **생성**: `/api/generate`. 사용자 단가표(`lib/price-memory.ts`)를 프롬프트에 넣음 (상한 있음). 단가표가 있으면 거기 없고 메모에서 말하지도 않은 가격은 0과 "(Price TBD)"로 비움. 단가표가 비어 있으면 AI가 추정한 가격이 그대로 들어감.
4. **편집**: 줄·섹션 편집, 단가 자동완성, Excel 가져오기, 영수증 스캔, good/better/best 옵션, 서명.
5. **PDF**: 브라우저에서 생성 → 미리보기·다운로드·공유.
6. **발송**: 이메일(`/api/send-email`) 또는 SMS(`/api/send-sms`) + 고객 포털 링크.
7. **결제**: `PaymentOptionModal` → `/api/create-payment-link` → Stripe Connect 결제 → `/payment-success`.

## 4. 작업 완료 보고서 (2026-10 추가)

`/history` → `JobCompletionSheet`: 사진 촬영 → `/api/completion-report`가 사진을 견적 줄에 매칭 → 검토 → `/api/estimates/[id]/completion`으로 확정(금액 변경은 서버 검증) → 잔금 결제 링크 → 고객 포털에 보고서 표시.
사진은 Supabase Storage `completion-photos` 버킷(비공개, 400KB, 이미지만). 오프라인이면 AI 매칭을 건너뛰고 수동 검토. 무료는 월 2회.

## 5. 오프라인·동기화

- IndexedDB 스토어(`lib/db.ts`): `estimates`, `photos`, `pendingAudio`, `priceList`, `clients` (`receipts`, `timeEntries`는 옛 데이터 보존용으로만 남음)
- `SyncManager` → `syncEstimates`(`lib/sync.ts`): 온라인 복귀 시 `estimates`·`estimate_items`·`clients` upsert, last-write-wins(`lib/sync-resolution.ts`), 동시 실행은 `lib/sync-single-flight.ts`로 막음
- 결제 상태(`amount_paid` 등)는 서버만 쓴다. DB 트리거 `guard_estimate_payment_state`가 클라이언트 push로 되돌리는 걸 막음
- 서비스 워커 `public/sw.js`(직접 작성): 페이지는 network-first + `/offline.html`, 정적 파일은 cache-first. production에서만 등록

---

## 6. API (app/api, 48개)

사용자 라우트는 Supabase Bearer 토큰(`lib/server/route-auth.ts`) + `checkRateLimit`. 웹훅은 Stripe 서명, 운영용은 `CRON_SECRET`.

| 영역 | 라우트 |
|---|---|
| AI | `generate`, `transcribe`, `parse-receipt`, `public/parse-receipt`, `completion-report` |
| 구독 | `billing/stripe/checkout`, `billing/stripe/portal`, `billing/subscription`, `billing/usage`, `webhooks/stripe/billing` |
| 결제 (Connect) | `stripe/connect/{onboard,status,dashboard-link}`, `payments/stripe/status`, `create-payment-link`, `estimates/[id]/completion`, `webhooks/stripe`, `webhooks/stripe/reconcile`(CRON) |
| 발송 | `send-email`, `send-sms`(크레딧 원장 RPC), `quotes/recovery/trigger`, `onboarding/lifecycle/trigger`(CRON) |
| 고객 포털 | `public/quotes/[token]`, `public/quotes/[token]/decision`, `estimates/[id]/share-link`, `public/capture-lead` |
| 팀 | `team/workspace`, `team/estimates`, `team/estimates/[id]`, `team/estimates/[id]/session`, `team/invites`, `team/invites/accept` |
| QuickBooks | `quickbooks/connect/start`, `quickbooks/connect/token`, `quickbooks/invoices/sync`, `quickbooks/status` |
| 추천 | `referrals/token`, `referrals/claim`, `referrals/status`, `referrals/track` |
| 분석·실험·피드백 | `analytics/events`, `analytics/funnel`, `pricing/offer`, `pricing/events`, `pricing/report`(CRON), `feedback`, `feedback/report`(CRON) |
| 동기화 | `sync/crdt` (UI에서 호출 안 함, PR #26에서 삭제 예정) |

## 7. AI

| 용도 | 기본 모델 | env |
|---|---|---|
| 견적 생성·완료 보고서 | Gemini `gemini-2.5-flash` 또는 OpenAI `gpt-4o` | `GEMINI_GENERATE_MODEL`, `OPENAI_GENERATE_MODEL` |
| 영수증 | `gpt-4o-mini` | `OPENAI_RECEIPT_MODEL` |
| 음성 | `whisper-1` | - |
| 견적 회수 메시지 | `gemini-2.5-flash` | `GEMINI_RECOVERY_MODEL` |

- 공급자 선택(`lib/ai/generate-provider.ts`): `GENERATE_AI_PROVIDER` 기본 `auto` → **`GEMINI_API_KEY`가 있으면 Gemini가 우선**, 없으면 OpenAI. 실패 시 다른 공급자로 재시도하지 않음.
- 프롬프트 원본: `lib/ai/generate-prompt.ts`, `lib/ai/completion-prompt.ts`. Gemini는 SDK 없이 REST `fetch`.

## 8. 요금제·한도

월 한도 (`lib/server/usage-quota.ts`, `lib/free-tier.ts`):

| 요금제 | 가격 | 견적 생성 | 전사(분) | 이메일 |
|---|---|---|---|---|
| Free | $0 | 3 | 3 | 3 |
| Starter | $34/월 | 80 | 60 | 60 |
| Pro | $59/월 | 250 | 180 | 200 |
| Team | $129/월 | 800 | 600 | 600 |

- 로그인 안 한 사용자: 견적 생성 3건. 생성 API 속도 제한: 10분에 20회.
- 실제 청구액은 `STRIPE_BILLING_PRICE_*` env의 Stripe price ID가 정함. 가격(`lib/marketing-plans.ts`)을 바꾸면 Stripe도 같이 바꿔야 함.
- 실효 요금제(`lib/server/effective-plan.ts`)는 구독 상태 + 추천 체험·보너스 기간을 합쳐 계산.
- QuickBooks·Pro PDF 템플릿은 Pro·Team 전용.

## 9. 데이터베이스 (supabase/migrations, 39개)

모든 테이블에 RLS 켜져 있음.

- 기본: `profiles`, `clients`, `estimates`, `estimate_items`, `feedback`
- 견적: `estimate_sections`, `estimate_section_items`, `estimate_attachments`, `estimate_share_links`
- 운영: `analytics_events`, `ops_alerts`, `sync_change_log`, `leads`
- 추천·사용량: `referral_tokens`, `referral_events`, `referral_claims`, `usage_counters_monthly`
- 가격 실험: `pricing_experiments`, `pricing_assignments`, `pricing_conversions`
- 자동화: `automations`, `job_queue`
- SMS: `sms_messages`, `sms_credit_ledger`
- 온보딩: `onboarding_lifecycle_sends`
- QuickBooks: `quickbooks_connections`, `quickbooks_invoice_links`
- 팀: `team_workspaces`, `team_workspace_members`, `team_workspace_invites`, `team_estimate_sessions`
- Storage: `completion-photos` 버킷
- 함수·트리거: `get_or_create_pricing_assignment`, `set_estimate_sent_at`, `claim_sms_send_credit`, `finalize_sms_send_success/failure`, `guard_estimate_payment_state`

`supabase_schema.sql`(루트)은 **일부만 담은 스냅샷**이야(21개 테이블, 팀·SMS·leads 등 빠짐). 스키마 기준은 `supabase/migrations/`.

## 10. 백그라운드 작업

- `supabase/functions/cron-scheduler`: `automations` 설정을 읽어 `sent` 견적(48h/168h 후)과 `paid` 견적에 후속 메일 작업을 `job_queue`에 넣음. `CRON_SECRET` 필요.
- `supabase/functions/send-message`: `job_queue`를 처리해 Resend로 발송(`RESEND_FROM_EMAIL`), 실패 시 재시도 예약.
- **운영 확인 결과 (2026-12-27, `supabase functions list`)**: `send-message`와 `cron-scheduler`가 배포돼 있어. 스케줄은 `20261201090000_schedule_followup_automation.sql` 끝의 명령을 손으로 실행해야 켜져.
- 사용자가 버튼으로 보내는 견적 회수(`/api/quotes/recovery/trigger`)는 이 파이프라인과 별개라 영향 없음.

## 11. 테스트·CI

- `pnpm test`: `tests/api/*.test.mjs` (node:test), 437개
- `pnpm test:e2e`: Playwright, `tests/e2e/*.spec.ts` 20개 (로컬 전용)
- CI(`.github/workflows/test.yml`): PR·main push 때 타입 검사, lint, `pnpm test`를 돌림. build·e2e는 CI에 없음
- `typecheck` 스크립트 없음 → `pnpm exec tsc --noEmit`로 직접 돌림

---

## 12. 알려진 빈틈 (코드로 확인)

1. **AI 크레딧 0**: OpenAI 크레딧이 없어 운영 `/api/generate`가 500 (2026-12-27 직접 호출). 다른 공급자로 넘어가는 처리는 없음.
2. **결제 통화가 항상 USD**: 캐나다 업자의 견적도 USD로 청구됨 (`lib/server/stripe-payment-link.ts`). 대상 시장이 정해지면 고침.
3. **단가표가 기기에만 저장됨**: 폰을 바꾸면 학습한 가격이 사라짐.
4. **자동 후속 연락은 꺼 둔 상태**: 스케줄을 손으로 켜기 전에는 돌지 않음 (10장).
5. **앱 UI 번역 없음**: 언어 선택은 있지만 실제로 바뀌는 화면이 거의 없음.
6. **CI가 build와 Playwright를 안 돌림**.
7. QuickBooks는 production API 호스트만 씀 → sandbox로 테스트할 수 없음.

## 13. 문서 정리 메모

- `.gitignore`가 `*.md`를 무시해. git에 올라가는 문서는 `AGENTS.md`, `CLAUDE.md`, `README.md`, `MASTER_SPECIFICATION.md`, `docs/LEAD_CATCHER_PLAN.md`, 이 파일뿐이고 나머지(`PRD/`, `docs/` 대부분)는 로컬 전용이야.
- SnapQuote API 목록은 이 문서 6장이 기준이야. (예전 `docs/api-spec.md`는 InkDesk 명세라 2026-12-01에 지웠어.)
