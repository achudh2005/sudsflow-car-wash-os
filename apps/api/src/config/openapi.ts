export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'SudsFlow: Car Wash Business OS API',
    version: '1.0.5',
    description:
      'Multi-branch Car Wash Business OS REST API with RBAC, integer-paise GST accounting, WhatsApp Cloud API integration, offline sync outbox, and read-only AI analytics.',
  },
  servers: [{ url: '/api', description: 'Relative API base' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Service and database readiness' },
    { name: 'Auth', description: 'Argon2 login, rotating refresh cookies, 2FA, sessions' },
    { name: 'Public', description: 'Public website packages, lounge board, customer /status/:token' },
    { name: 'Operations', description: 'Customers, vehicles, packages, orders, QC, attendance, outbox' },
    { name: 'Finance', description: 'GST invoices, payments, refunds, cash drawer, expenses, P&L' },
    { name: 'WhatsApp & Retention', description: 'Cloud API messaging, webhooks, reminders, coupons, loyalty, bookings' },
    { name: 'Intelligence & Admin', description: 'BI reports, AI assistant, branches, audit logs, settings' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'API and PostgreSQL health check',
        responses: { '200': { description: 'Service healthy' } },
      },
    },
    '/openapi.json': {
      get: {
        tags: ['Health'],
        summary: 'OpenAPI 3.1 specification document',
        responses: { '200': { description: 'OpenAPI JSON document' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in with email or E.164 phone and password (+ optional TOTP)',
        responses: {
          '200': { description: 'Access token + user profile' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token cookie and issue new access token',
        responses: { '200': { description: 'Refreshed access token' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        summary: 'Get authenticated user profile and permissions',
        responses: { '200': { description: 'Authenticated user' } },
      },
    },
    '/orders': {
      get: {
        tags: ['Operations'],
        security: [{ bearerAuth: [] }],
        summary: 'List active and historical service orders for current branch',
        responses: { '200': { description: 'Order list' } },
      },
    },
    '/orders/check-in': {
      post: {
        tags: ['Operations'],
        security: [{ bearerAuth: [] }],
        summary: 'Quick vehicle check-in and service order creation',
        responses: { '201': { description: 'Created service order' } },
      },
    },
    '/orders/{id}/status': {
      patch: {
        tags: ['Operations'],
        security: [{ bearerAuth: [] }],
        summary: 'Transition order through strict 9-stage state machine',
        responses: { '200': { description: 'Updated order' } },
      },
    },
    '/sync/outbox': {
      post: {
        tags: ['Operations'],
        security: [{ bearerAuth: [] }],
        summary: 'Idempotent batch replay for offline staff actions',
        responses: { '200': { description: 'Batch sync results' } },
      },
    },
    '/invoices': {
      post: {
        tags: ['Finance'],
        security: [{ bearerAuth: [] }],
        summary: 'Generate gap-free FY GST invoice for a service order',
        responses: { '201': { description: 'Created GST invoice' } },
      },
    },
    '/payments': {
      post: {
        tags: ['Finance'],
        security: [{ bearerAuth: [] }],
        summary: 'Record payment (Cash/UPI/Card) in integer paise',
        responses: { '201': { description: 'Recorded payment' } },
      },
    },
    '/public/status/{token}': {
      get: {
        tags: ['Public'],
        summary: 'Tokenized bilingual customer vehicle wash status',
        responses: { '200': { description: 'Customer status payload' } },
      },
    },
    '/reports/daily': {
      get: {
        tags: ['Intelligence & Admin'],
        security: [{ bearerAuth: [] }],
        summary: 'Owner-only Daily Business Report',
        responses: { '200': { description: 'Daily business summary' }, '403': { description: 'Forbidden' } },
      },
    },
    '/ai/query': {
      post: {
        tags: ['Intelligence & Admin'],
        security: [{ bearerAuth: [] }],
        summary: 'Owner-only read-only AI business analytics query',
        responses: { '200': { description: 'Grounded analytics response' }, '403': { description: 'Forbidden' } },
      },
    },
  },
} as const;
