# Authentication Flow Documentation

## Overview

This app uses a **passwordless email-based authentication** system with passcode verification. Authentication is handled via Bearer tokens stored securely on the device.

## Technology Stack

- **HTTP Client**: `redaxios` (lightweight axios alternative)
- **Token Storage**: `expo-secure-store` (mobile) / `localStorage` (web)
- **State Management**: React Context API
- **Query Management**: TanStack React Query
- **Routing**: Expo Router (file-based routing)

---

## Authentication Architecture

### Core Components

1. **`store/auth.tsx`** - Auth state management (user, status, chain data)
2. **`store/saved.ts`** - Persistent storage (token, userUID, chainUID)
3. **`providers/AuthProvider.tsx`** - Auth initialization and session management
4. **`api/axios.ts`** - HTTP client with base URL configuration
5. **`api/login.ts`** - Login API functions
6. **`app/index.tsx`** - Root routing logic based on auth state
7. **`app/loading.tsx`** - Loading screen with smart redirects
8. **`app/(auth)/_layout.tsx`** - Protected route wrapper

### Auth Status States

```typescript
enum AuthStatus {
  LoggedIn,    // User is authenticated
  LoggedOut,   // User is not authenticated
  Pending,     // Auth state is being determined
}
```

---

## Login Flow (Step by Step)

### 1. User Requests Passcode

**File**: `app/onboarding/login.tsx`

```
User enters email → Click "Send"
  ↓
POST /v2/login/email
  Body: { email: string, app: true }
  ↓
Server sends passcode to email
  ↓
UI shows passcode input field
```

**Code**:
```typescript
loginEmail(email, true)
  .then((res) => res.data) // Returns passcode in dev mode
```

### 2. User Enters Passcode

```
User enters 6-digit passcode → Click "Login"
  ↓
Encode email as base64
  ↓
GET /v2/login/validate?u={base64Email}&apiKey={passcode}
  ↓
Server validates and returns { user: User, token: string }
```

**Code**:
```typescript
const emailBase64 = btoa(email);
loginValidate(emailBase64, passcode)
  .then((res) => res.data)
```

### 3. Save Credentials

**File**: `app/onboarding/login.tsx` (onSuccess handler)

```
Receive { user, token } from server
  ↓
Save to SavedStore:
  - userUID: user.uid
  - token: token
  - chainUID: "" (empty initially)
  ↓
Set axios default auth header:
  axios.defaults.auth = "Bearer " + token
  ↓
Invalidate React Query auth cache
```

**Code**:
```typescript
setSaved({
  userUID: data.user.uid,
  token: data.token,
  chainUID: "",
});

axios.defaults.auth = "Bearer " + data.token;

queryClient.invalidateQueries({
  queryKey: ["auth"],
  refetchType: "all",
  exact: false,
});
```

### 4. Session Bootstrap

**File**: `providers/AuthProvider.tsx`

```
App starts / Auth queries invalidated
  ↓
AuthProvider reads SavedStore (userUID, token)
  ↓
If credentials exist:
  - Set axios.defaults.auth = "Bearer " + token
  - Fetch user data: GET /v2/user?user_uid={userUID}
  ↓
On success:
  - setAuthStatus(AuthStatus.LoggedIn)
  - setAuthUser(user)
  ↓
On 401 error:
  - setAuthStatus(AuthStatus.LoggedOut)
  - setAuthUser(null)
  ↓
If no credentials:
  - setAuthStatus(AuthStatus.LoggedOut)
```

**Code**:
```typescript
const queryUser = useQuery({
  queryKey: ["auth", "user"],
  async queryFn() {
    const { userUID, token } = saved;
    if (!userUID && !token) return null;

    axios.defaults.auth = "Bearer " + token;
    return await userGetByUID(undefined, userUID, {
      addApprovedTOH: true,
      addNotification: true,
    }).then((res) => res.data);
  },
});

// Set auth status based on query result
useEffect(() => {
  if (queryUser.data?.uid) {
    setAuthStatus(AuthStatus.LoggedIn);
    setAuthUser(queryUser.data);
  } else if (queryUser.data === null && !queryUser.isLoading) {
    setAuthStatus(AuthStatus.LoggedOut);
    setAuthUser(null);
  }
}, [queryUser.dataUpdatedAt, queryUser.isLoading]);
```

### 5. Navigation Based on Auth State

**File**: `app/index.tsx` and `app/loading.tsx`

```
Auth state changes
  ↓
Check authStatus:
  ↓
  ├─ Pending → /loading
  ├─ LoggedOut → /onboarding/step1
  └─ LoggedIn → Check user state:
      ├─ No GDPR acceptance → /(auth)/gdpr
      ├─ No chain selected → /(auth)/select-chain
      └─ Fully authenticated → /(auth)/(tabs)/(index)
```

**Code**:
```typescript
// app/index.tsx
if (authStatus === AuthStatus.Pending) {
  return <Redirect href="/loading" />;
}

if (authStatus === AuthStatus.LoggedOut || !authUser) {
  return <Redirect href="/onboarding/step1" />;
}

if (!authUser.accepted_dpa || !authUser.accepted_toh) {
  return <Redirect href="/(auth)/gdpr" />;
}

if (!saved.chainUID) {
  return <Redirect href="/(auth)/select-chain" />;
}

return <Redirect href="/(auth)/(tabs)/(index)" />;
```

### 6. Protected Routes

**File**: `app/(auth)/_layout.tsx`

```
User navigates to /(auth)/* route
  ↓
Check authStatus:
  ↓
  ├─ LoggedOut → Redirect to /onboarding/step1
  ├─ Pending or !authUser → Redirect to /loading
  └─ LoggedIn → Render protected content
      ↓
      Load chain data if chainUID exists:
        - GET /v2/chain?chain_uid={chainUID}
        - GET /v2/user/all-chain?chain_uid={chainUID}
        - GET /v2/route/order?chain_uid={chainUID}
        - GET /v2/bag/all-chain?chain_uid={chainUID}
        - GET /v2/bulky/all-chain?chain_uid={chainUID}
```

---

## Logout Flow

**File**: `components/custom/LogoutLink.tsx`

```
User clicks logout button
  ↓
Show confirmation dialog (web: window.confirm, mobile: Alert.alert)
  ↓
User confirms
  ↓
Clear auth state immediately:
  - axios.defaults.auth = undefined
  - resetSaved() → Clear token, userUID, chainUID
  - resetAuth() → Set authStatus to LoggedOut
  - resetChat() → Clear chat state
  - OneSignal.logout() (if logged in)
  ↓
Call logout API in background:
  DELETE /v2/logout
  ↓
Auth state change triggers redirect to /onboarding/step1
```

**Code**:
```typescript
function onLogout() {
  // Clear auth state immediately
  axios.defaults.auth = undefined;
  resetSaved();
  resetAuth(); // Sets authStatus to LoggedOut
  resetChat();

  if (isLoggedIn) {
    OneSignal.logout();
    setIsLoggedIn(false);
  }

  // Call logout API in background (non-blocking)
  logout().catch((err) => {
    console.error("Logout API error (non-critical):", err);
  });

  // Navigation happens automatically via auth state change
}
```

---

## Token Management

### Token Storage

**File**: `store/saved.ts`

- **Mobile (iOS/Android)**: `expo-secure-store` (encrypted storage)
- **Web**: `localStorage` (browser storage)

```typescript
const storage = Platform.OS == "web"
  ? {
      get: (k: string) => localStorage.getItem(k) || "",
      set: (k: string, v: string) => localStorage.setItem(k, v),
    }
  : {
      get: (k: string) => SecureStore.getItem(k),
      set: (k: string, v: string) => SecureStore.setItem(k, v),
    };
```

### Token Attachment to Requests

**File**: `api/axios.ts` and throughout the app

All authenticated requests automatically include the token via:

```typescript
axios.defaults.auth = "Bearer " + token;
```

This sets the `Authorization` header for all subsequent requests:
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Public vs Protected Endpoints

**Public endpoints** (no auth required):
```typescript
// Explicitly pass auth: undefined to prevent token attachment
loginEmail(email, isApp) // auth: undefined in request config
loginValidate(u, apiKey) // auth: undefined in request config
```

**Protected endpoints** (auth required):
```typescript
// Use default axios instance (token automatically attached)
userGetByUID(chainUID, userUID)
chainGet(chainUID)
bagGetAllByChain(chainUID, userUID)
```

---

## Token Refresh

**File**: `api/login.ts`

A refresh token endpoint exists but is not currently auto-implemented:

```typescript
export function refreshToken() {
  return axios.post<{ user: User; token: string }>("/v2/refresh-token");
}
```

**To implement auto-refresh on 401**:
1. Add an axios response interceptor
2. Catch 401 errors
3. Call `refreshToken()`
4. Retry the original request with new token
5. If refresh fails, logout user

---

## Error Handling

### 401 Unauthorized

```
Request fails with 401
  ↓
AuthProvider detects error
  ↓
setAuthStatus(AuthStatus.LoggedOut)
  ↓
User redirected to /onboarding/step1
```

### Network Errors

```
Request fails (network offline)
  ↓
React Query marks as "paused"
  ↓
After 3 seconds → Redirect to /(auth)/offline-no-data
```

### Invalid Passcode

```
loginValidate fails
  ↓
onError handler called
  ↓
Show alert (web: window.alert, mobile: Alert.alert)
  ↓
Reset tokenSent state → User can retry
```

---

## Security Considerations

### Token Storage
- ✅ Mobile: Encrypted via `expo-secure-store`
- ⚠️ Web: Plain text in `localStorage` (standard for web apps)

### Token Transmission
- ✅ HTTPS only (enforced by API base URL)
- ✅ Bearer token in Authorization header

### Token Expiration
- ⚠️ No automatic refresh implemented (manual refresh endpoint exists)
- ⚠️ No token expiration check on client side

### Recommendations
1. Implement automatic token refresh on 401
2. Add token expiration timestamp check
3. Consider using HTTP-only cookies for web (if backend supports)
4. Add rate limiting for login attempts

---

## Key Files Reference

| File | Purpose |
|------|---------|
| `store/auth.tsx` | Auth state (user, status, chain data) |
| `store/saved.ts` | Persistent storage (token, userUID, chainUID) |
| `providers/AuthProvider.tsx` | Session bootstrap and management |
| `api/axios.ts` | HTTP client configuration |
| `api/login.ts` | Login/logout API functions |
| `api/user.ts` | User data API functions |
| `app/index.tsx` | Root routing logic |
| `app/loading.tsx` | Loading screen with smart redirects |
| `app/(auth)/_layout.tsx` | Protected route wrapper |
| `app/onboarding/login.tsx` | Login UI and form handling |
| `components/custom/LogoutLink.tsx` | Logout button and logic |

---

## Environment Variables

```bash
# .env
EXPO_PUBLIC_API_BASE_URL="https://app.clothingloop.org/api"
EXPO_PUBLIC_ONESIGNAL_APP_ID="f1cdfd23-1133-43dd-9070-c5ad00a436ed"
```

---

## Flow Diagrams

### Login Flow Diagram

```
┌─────────────┐
│ User enters │
│    email    │
└──────┬──────┘
       │
       ▼
┌─────────────────────┐
│ POST /v2/login/email│
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│ Email with passcode │
│   sent to user      │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│ User enters passcode│
└──────┬──────────────┘
       │
       ▼
┌──────────────────────┐
│GET /v2/login/validate│
└──────┬───────────────┘
       │
       ▼
┌─────────────────────┐
│ Receive user + token│
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│  Save to storage    │
│  Set axios header   │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│ Invalidate queries  │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│  AuthProvider       │
│  fetches user data  │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│ Set LoggedIn status │
└──────┬──────────────┘
       │
       ▼
┌─────────────────────┐
│ Navigate based on   │
│   user state        │
└─────────────────────┘
```

### Logout Flow Diagram

```
┌─────────────────┐
│ User clicks     │
│ logout button   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Show confirm    │
│    dialog       │
└────────┬────────┘
         │
         ▼
┌─────────────────────┐
│ Clear axios header  │
│ Clear saved storage │
│ Set LoggedOut status│
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│ Call DELETE /logout │
│   (background)      │
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│ Auth state change   │
│ triggers redirect   │
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│ Navigate to         │
│ /onboarding/step1   │
└─────────────────────┘
```

---

## Troubleshooting

### Issue: Stuck on loading screen
**Cause**: Auth status never changes from `Pending`  
**Solution**: Check that `AuthProvider` properly sets status to `LoggedIn` or `LoggedOut`

### Issue: Token not attached to requests
**Cause**: `axios.defaults.auth` not set  
**Solution**: Ensure token is set after login and on app start

### Issue: Logout doesn't redirect
**Cause**: `resetAuth()` was setting status to `Pending` instead of `LoggedOut`  
**Solution**: Fixed in `store/auth.tsx` to set `LoggedOut`

### Issue: Alert doesn't show on web
**Cause**: React Native `Alert.alert` doesn't work on web  
**Solution**: Use `Platform.OS === "web" ? window.confirm() : Alert.alert()`

### Issue: Login form hangs after success
**Cause**: `tokenSent` state not reset, preventing navigation  
**Solution**: Let auth state drive navigation, reset `tokenSent` only on error

---

## Future Improvements

1. **Automatic Token Refresh**
   - Implement axios interceptor for 401 responses
   - Call `/v2/refresh-token` automatically
   - Retry failed request with new token

2. **Biometric Authentication**
   - Use `expo-local-authentication`
   - Store token securely, unlock with fingerprint/face

3. **Session Timeout**
   - Track last activity timestamp
   - Auto-logout after inactivity period

4. **Multi-device Management**
   - Show list of active sessions
   - Allow remote logout from other devices

5. **Remember Me**
   - Optional persistent login
   - Configurable session duration
