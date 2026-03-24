# Realtime Task System - Frontend

A modern, real-time task management system frontend built with React, TypeScript, and WebSocket technology for seamless real-time collaboration.

## 📋 Hướng dẫn Cài đặt và Chạy Local

### Yêu cầu Hệ thống
- **Node.js**: v18+ (khuyến nghị v20+)
- **npm**: v9+
- **Backend API**: Chạy trên `localhost:3001` (xem hướng dẫn backend)

### Bước Cài đặt

1. **Clone hoặc vào thư mục project**
   ```bash
   cd realtime_task_system_frontend
   ```

2. **Cài đặt dependencies**
   ```bash
   npm install
   ```

3. **Cấu hình environment** (nếu cần)
   - Mặc định: Frontend kết nối đến `localhost:3001` (backend)
   - File cấu hình chính: `src/api/client.ts`
   - Có thể thay đổi URL backend tại đây nếu deploy trên server khác

4. **Chạy development server**
   ```bash
   npm run dev
   ```
   - Server sẽ chạy trên: `http://localhost:5173` (hoặc port khác nếu 5173 bị chiếm)
   - Ứng dụng sẽ auto-reload khi chỉnh sửa file

5. **Build cho production**
   ```bash
   npm run build
   ```
   - Output: `dist/` folder
   - File `dist/index.html` là entry point chính

6. **Preview build locally**
   ```bash
   npm run preview
   ```

---

## 🏗️ Giải thích Quyết định Kỹ thuật

### 1. **Kiến trúc State Management - Redux Pattern**
```typescript
// File: src/state/store.tsx
```

**Quyết định**: Sử dụng `useReducer + useContext` thay vì Redux library

**Lý do**:
- Giảm dependency (không cần cài Redux, Redux Toolkit)
- Đủ cho yêu cầu quản lý state trung bình
- Code gọn hơn, dễ hiểu hơn cho team nhỏ
- Tránh "Redux boilerplate" (actions, reducers, selectors riêng biệt)

**Cấu trúc**:
- `AppState`: Interface chính chứa toàn bộ state
- `AppAction`: Union type cho tất cả actions (CREATE_TASK, UPDATE_TASK, v.v.)
- `appReducer()`: Centralized reducer function
- `useAppState()`: Custom hook để access state + dispatch từ bất kỳ component nào

**Trade-off**: Nếu state phức tạp hơn, nên migrate sang Redux Toolkit hoặc Zustand

---

### 2. **Real-time Communication - Socket.IO + Event-driven**
```typescript
// File: src/websocket/socketClient.ts
// File: src/hooks/useWebSocket.ts
```

**Quyết định**: Sử dụng Socket.IO (không phải native WebSocket)

**Lý do**:
- Tự động fallback nếu WebSocket không support (long-polling)
- Re-connection logic có sẵn (không phải implement manual)
- Room-based broadcasting (emit to workspace/specific user)
- Event-driven: dễ thêm event type mới

**Event Flow**:
```
Client emit: create_task
    ↓
Server receives → process → broadcast to room/users
    ↓
Other clients receive: task_created/update_task/personal_notification
    ↓
Redux dispatch → UI update (real-time)
```

**Customization Points**:
- `src/websocket/events.ts`: Định nghĩa tất cả event types
- `src/hooks/useWebSocket.ts`: Lắng nghe events + dispatch actions
- `src/hooks/useWebSocketNotifications.ts`: Xử lý notification events riêng

---

### 3. **Notification System - Hai Tầng (Workspace + Personal)**
```typescript
// File: src/state/store.tsx (actions: NOTIFICATION_ADD, PERSONAL_NOTIFICATION_ADD)
```

**Quyết định**: Phân tách notification thành 2 loại

| Loại | Scope | Sử dụng | UI |
|------|-------|--------|-----|
| **Workspace** | Broadcast tới tất cả members | Task created, task updated | 🔔 Bell icon |
| **Personal** | Chỉ users được tag | User được mention trong task | ⭐ Star icon |

**Lý do**:
- Tránh spam (không phải mọi người đều muốn biết mọi task)
- Personal notification: cho phép focus vào tasks liên quan đến user
- Backend xử lý targeting (socket registry: email → socketId mapping)

**Codeflow**:
```
TaskBoard → create_task event
    ↓
Backend:
  - Emit workspace notification → server.in(workspaceId)
  - For each tagged user: emit personal_notification → getSocketIdsForUser(email)
    ↓
Frontend:
  - NotificationCenter.tsx: hiển thị 2 dropdown riêng
  - Mark as read, clear history tự quản
```

---

### 4. **API Layer - Abstraction với Axios**
```typescript
// File: src/api/client.ts
// File: src/api/auth.ts, tasks.ts, workspaces.ts
```

**Quyết định**: Tách API calls thành các file module (auth, tasks, workspaces)

**Lý do**:
- Dễ reuse API endpoints
- Centralized error handling
- JWT token management (auto-attach headers)
- Mock data dễ thay thế trong testing

**Cấu trúc**:
```
api/
  ├── client.ts          # Axios instance + interceptors (JWT token handling)
  ├── auth.ts            # login, register, refresh token
  ├── tasks.ts           # CRUD tasks
  ├── workspaces.ts      # workspace management
  ├── types.ts           # API response types
  └── [module].ts
```

**Token Management** (`src/utils/tokenManager.ts`):
- `getTokens()`: Lấy từ localStorage
- `setTokens()`: Lưu vào localStorage + axios header
- `clearTokens()`: Logout

---

### 5. **Component Organization - Feature-Based Folder Structure**
```
src/
  ├── api/               # API calls + types
  ├── features/          # Feature modules
  │   ├── auth/          # Login/Register
  │   ├── tasks/         # Kanban board, task cards
  │   ├── workspace/     # Workspace layout, sidebar
  │   └── notifications/ # Notification center
  ├── hooks/             # Custom hooks (WebSocket, etc)
  ├── state/             # Redux store + context
  ├── styles/            # Global CSS (no Tailwind/Styled-components)
  ├── utils/             # Helper functions
  └── websocket/         # Socket.IO setup + events
```

**Lý do**:
- Mỗi feature có module riêng → dễ scale
- Dễ tìm files liên quan
- Có thể tách thành monorepo sau nếu cần

---

### 6. **CSS Approach - Vanilla CSS + Inline Styles**
```typescript
// Không dùng Tailwind, Styled-components, hoặc CSS-in-JS library
// Dùng: Vanilla CSS + React inline styles
```

**Quyết định**: Dùng vanilla CSS + inline styles

**Lý do**:
- Giảm bundle size (no tailwind, postcss processing)
- Dễ override styles cho mobile responsive
- Performance tốt (no runtime style generation)
- Mình quen không phải học syntax mới

**File chính**: `src/styles/global.css`

**Trade-off**:
- Code less re-usable (repeated inline styles)
- Nên migration sang Tailwind nếu project grow

---

### 7. **Kanban Board - useMemo + Task Sorting**
```typescript
// File: src/features/tasks/TaskBoard.tsx
const byStatus = useMemo(
  () => statusColumns.reduce((acc, col) => { ... }),
  [filteredTasks]
);
```

**Quyết định**: Dùng `useMemo` để group tasks by status

**Lý do**:
- Tránh re-compute mỗi render
- Performance tốt khi task list lớn (100+ tasks)
- Sorting được cache

**Logic**:
1. Lấy all tasks from state
2. Filter by search text + status dropdown
3. Group by status (TODO, IN_PROGRESS, DONE)
4. Render 3 columns (mỗi column là 1 status group)

---

### 8. **Deadline Alerts - Try-Catch + Fallback**
```typescript
const deadlineAlerts = useMemo(() => {
  try {
    return filteredTasks.filter(t => {
      if (!t.deadline || t.status === TaskStatus.DONE) return false;
      const deadline = new Date(t.deadline).getTime();
      return deadline < Date.now() + 24*3600*1000; // 24h
    });
  } catch {
    return []; // Fallback nếu error
  }
}, [filteredTasks]);
```

**Quyết định**: Thêm try-catch + fallback array

**Lý do**:
- Tránh error crash toàn app
- Date parsing có thể fail (invalid format)
- Graceful degradation (fail silent, show empty list)

---

### 9. **Tab Sync Provider - Cross-Tab Communication**
```typescript
// File: src/state/TabSyncProvider.tsx
```

**Quyết định**: Dùng `window.localStorage` events để sync state giữa tabs

**Lý do**:
- Logout trên tab 1 → tất cả tabs khác logout
- Switch workspace trên tab 1 → tab 2 cập nhật
- Tránh inconsistency

**Mechanism**:
```
Tab 1: dispatch action
   ↓
localStorage.setItem('broadcast_*', data)
   ↓
Tab 2: addEventListener('storage') → dispatch same action
```

---

## 🚀 Những Điểm Sẽ Cải thiện Nếu Có Thêm Thời gian

### 1. **State Management - Migration sang Zustand hoặc Redux Toolkit**
**Status**: Low priority (hiện tại đủ)

**Lý do cải thiện**:
- `useReducer` có thể become unwieldy khi state 2x-3x lớn
- Redux Toolkit có DevTools tốt cho debugging
- Middleware support (persistence, logging, middleware chains)

**Effort**: 2-3 days (refactor store structure)

---

### 2. **Performance Optimization - Code Splitting + Lazy Loading**
**Status**: Medium priority

**Improvements**:
```bash
# Hiện tại: Single JS bundle (284KB gzip)
# Should: Split by route
  - auth.js (login page) ~ 50KB
  - workspace.js (main app) ~ 200KB
  - lazy load → faster initial load
```

**Implementation**:
```typescript
import { lazy, Suspense } from 'react';

const LoginPage = lazy(() => import('./features/auth/LoginPage'));
const WorkspaceLayout = lazy(() => import('./features/workspace/WorkspaceLayout'));

// Use with Suspense wrapper
```

**Expected improvement**: TTI (Time to Interactive) sau 50% → 30%

---

### 3. **Testing - Add Unit + Integration Tests**
**Status**: High priority (currently 0% coverage)

**Should add**:
```
Unit tests:
  - API client (token refresh, error handling)
  - reducer logic (task CRUD operations)
  - utility functions (date formatting, etc)

Integration tests:
  - WebSocket connection flow
  - Real-time task updates
  - Notification dispatch
  - Cross-tab communication

E2E tests (Playwright/Cypress):
  - Complete user journey (login → create task → tag users → see notification)
  - Collaborative scenario (2 users updating same task)
```

**Coverage target**: 70%+ (from 0%)

---

### 4. **Responsive Design - Mobile Support**
**Status**: High priority (currently desktop-only)

**Changes needed**:
- Hamburger menu for navigation
- Tab-based kanban (不show all 3 columns at once)
- Bottom sheet for workspace info
- Touch-optimized button sizes (min 48px)

**Effort**: 3-4 days (CSS media queries + component adjustments)

---

### 5. **Error Handling UI - Better UX**
**Status**: Medium priority

**Current**:
```typescript
if (error) {
  return <div>{error}</div>;
}
```

**Should be**:
```
- Error boundaries (Sentry integration)
- Retry logic for failed requests
- Optimistic updates (show change immediately, revert if fails)
- Loading skeletons (instead of blank screen)
- Error toast notifications (instead of modal dialogs)
```

**Libraries**: `react-query` or `SWR` (auto retry, caching, error boundaries)

---

### 6. **Accessibility (a11y) - WCAG Compliance**
**Status**: Low priority (currently not accessible)

**Improvements**:
- Add `aria-*` attributes to buttons/inputs
- Keyboard navigation (tab, enter, escape)
- Screen reader support
- Color contrast check
- Focus indicators

**Tool**: `eslint-plugin-jsx-a11y`

---

### 7. **Dark/Light Mode Theme**
**Status**: Low priority

**Implementation**:
```typescript
// src/state/store.tsx: add theme state
// CSS variables: --bg, --text, --accent-light/dark

// Toggle: theme button in header
// Persist: localStorage.setItem('theme_preference')
```

---

### 8. **Notification Persistence - IndexedDB**
**Status**: Medium priority

**Current**: Notifications lost on page refresh

**Should**:
```
IndexedDB schema:
  - notifications table (id, workspaceId, createdAt, read)
  - Load from IndexedDB on app startup
  - Mark as read → update IndexedDB
  - Sync with server periodically
```

**Library**: `dexie.js` (wrapper for IndexedDB)

---

### 9. **Offline Support - Service Worker**
**Status**: Low priority (nice-to-have)

**Features**:
- Offline: show cached tasks
- Online: sync updates
- Background sync (queue requests when offline, send when online)

**Tool**: Workbox (or manual Service Worker)

---

### 10. **Performance Monitoring - Sentry + Web Vitals**
**Status**: Medium priority

**Setup**:
```typescript
// src/main.tsx
import * as Sentry from "@sentry/react";
import { CaptureConsole } from "@sentry/integrations";

Sentry.init({
  dsn: process.env.REACT_APP_SENTRY_DSN,
  integrations: [new CaptureConsole(), ...],
  tracesSampleRate: 0.1,
});

// Monitor Web Vitals (LCP, FID, CLS)
```

**Benefit**: Real-time error tracking, performance insights

---

### 11. **Better Type Safety - Strict TypeScript**
**Status**: Low priority (current: mostly strict)

**Changes**:
```typescript
// tsconfig.json
"strict": true,              // ✓ already enabled
"noImplicitAny": true,       // ✓
"strictNullChecks": true,    // ✓
"strictFunctionTypes": true, // ✓

// Should add:
"exactOptionalPropertyTypes": true,
"noImplicitReturns": true,
```

**Benefit**: Catch more bugs at compile-time

---

### 12. **Component Documentation - Storybook**
**Status**: Low priority

**Setup**:
```
storybook/
  ├── Button.stories.tsx
  ├── Modal.stories.tsx
  ├── TaskCard.stories.tsx
  └── ...
```

**Command**: `npm run storybook` → Open component gallery

**Benefit**: Visual testing, component isolation, UI documentation

---

## 📁 File Structure Explanation

```
src/
├── api/                        # API integration layer
│   ├── auth.ts                 # Auth endpoints (login, register, refresh token)
│   ├── client.ts              # Axios instance + interceptors
│   ├── tasks.ts               # Task CRUD endpoints
│   ├── types.ts               # API response types
│   └── workspaces.ts          # Workspace endpoints
├── features/                   # Feature modules
│   ├── auth/
│   │   └── LoginPage.tsx       # Login form + authentication
│   ├── notifications/
│   │   └── NotificationCenter.tsx # Notification dropdowns (🔔 + ⭐)
│   ├── tasks/
│   │   └── TaskBoard.tsx       # Kanban board + task management
│   └── workspace/
│       └── WorkspaceLayout.tsx # Main layout container (sidebar + content)
├── hooks/                      # Custom React hooks
│   ├── useWebSocket.ts        # Setup WebSocket connection + event listeners
│   └── useWebSocketNotifications.ts # Listen to notification events
├── state/
│   ├── store.tsx              # Redux store (useReducer + useContext)
│   └── TabSyncProvider.tsx    # Cross-tab state sync (localStorage)
├── styles/
│   └── global.css             # Global styles + media queries
├── utils/
│   └── tokenManager.ts        # JWT token storage + management
├── websocket/
│   ├── events.ts              # Event type definitions (ServerToClientEvents, etc)
│   └── socketClient.ts        # Socket.IO client initialization
├── App.tsx                    # Root component (routes + auth)
└── main.tsx                   # Vite entry point
```

---

## 🔌 Environment Variables (if needed)

Create `.env.local` (not committed):
```env
VITE_API_URL=http://localhost:3001
VITE_WS_URL=ws://localhost:3001
```

Reference in code:
```typescript
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
```

---

## 📦 Dependencies Overview

**Core**:
- `react`: UI library
- `react-router-dom`: Client-side routing
- `typescript`: Type safety

**API & Networking**:
- `axios`: HTTP client
- `socket.io-client`: Real-time communication

**Development**:
- `vite`: Build tool (fast dev server, optimized production build)
- `@types/react`: TypeScript definitions

**No** external UI library (Tailwind, Material-UI) → Vanilla CSS for simplicity

---

## 💡 Common Development Tasks

### Add a new task action
1. Add action type in `src/state/store.tsx`
2. Handle in `appReducer()`
3. Dispatch from component: `dispatch({ type: 'ACTION_NAME', payload: ... })`

### Add a new API endpoint
1. Create function in `src/api/[module].ts`
2. Use in component: `await fetchData()`
3. Update state: `dispatch({ type: 'ACTION_NAME', payload: response })`

### Add WebSocket event
1. Add event type in `src/websocket/events.ts`
2. Listen in hook: `socket.on('event_name', handler)`
3. Dispatch action in handler

### Debug WebSocket
```typescript
// In browser console
const socket = getSocket();
socket.onAny((event, ...args) => console.log(event, args)); // Log all events
```

---

## 📝 Notes

- **No Build**: 현재 production 빌드 안 함 (locally developed only)
- **CORS**: Backend must allow frontend origin in CORS config
- **JWT Token**: Stored in localStorage (should use httpOnly cookies in production)
- **Real-time Sync**: Depends on backend WebSocket gateway running on `:3001`

---

## ❓ Troubleshooting

**Q: "WebSocket connection failed"**
- A: Ensure backend running on `localhost:3001`
- Check: `npm run dev` in backend folder

**Q: "Tasks not updating in real-time"**
- A: Check browser DevTools → Network → WS tab
- Is socket connected (status should be "connected")?
- Check backend logs for emit errors

**Q: "Notifications not appearing"**
- A: Verify backend registered user email in socket registry
- Check: Are personal notification events reaching frontend (DevTools Network)?

---

Created: 2026-03-24
Last Updated: 2026-03-24
