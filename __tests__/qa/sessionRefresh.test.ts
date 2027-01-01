const mockStore: Record<string, any> = {};

jest.mock('../../src/common/Utils', () => ({
  Utils: {
    getData: jest.fn(async (key: string) =>
      Object.prototype.hasOwnProperty.call(mockStore, key) ? mockStore[key] : null,
    ),
    storeData: jest.fn(async (key: string, value: any) => {
      mockStore[key] = value;
    }),
  },
}));

jest.mock('../../src/config/Key', () => ({
  BaseUrl: { base_url: 'https://example.test/' },
  showSuccessToast: jest.fn(),
}));

jest.mock('../../src/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => true,
    getRootState: () => ({ index: 0, routes: [{ name: 'HomeStack' }] }),
  },
}));

jest.mock('../../src/services/AuthService', () => ({}));

const mockResetRootToLogin = jest.fn();
jest.mock('../../src/navigation/navigationUtils', () => ({
  resetRootToLogin: (...args: any[]) => mockResetRootToLogin(...args),
}));

import { apiClient } from '../../src/services/APIconfig';

const jsonResponse = (status: number, body: any) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

describe('session refresh', () => {
  beforeEach(() => {
    Object.keys(mockStore).forEach(key => delete mockStore[key]);
    mockResetRootToLogin.mockClear();
    global.fetch = jest.fn() as any;
  });

  it('refreshes an expired access token and retries the original request', async () => {
    mockStore._TOKEN = 'expired-access';
    mockStore._REFRESH_TOKEN = 'refresh-token';
    mockStore._USER_INFO = { first_name: 'Kavita' };

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        jsonResponse(401, {
          success: false,
          message: 'Authentication credentials were not provided or are invalid.',
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          data: { access: 'new-access', refresh: 'new-refresh' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          data: { first_name: 'Kavita' },
        }),
      );

    const result = await apiClient('customers/profile/', { method: 'GET' });

    expect(result.success).toBe(true);
    expect(mockStore._TOKEN).toBe('new-access');
    expect(mockStore._REFRESH_TOKEN).toBe('new-refresh');
    expect(mockStore._USER_INFO).toEqual({ first_name: 'Kavita' });
    expect(mockResetRootToLogin).not.toHaveBeenCalled();
    expect((global.fetch as jest.Mock).mock.calls[1][0]).toBe(
      'https://example.test/user/token/refresh/',
    );
    expect((global.fetch as jest.Mock).mock.calls[2][1].headers.Authorization).toBe(
      'Bearer new-access',
    );
  });

  it('sends the user to login only when refresh fails, without clearing stored data', async () => {
    mockStore._TOKEN = 'expired-access';
    mockStore._REFRESH_TOKEN = 'refresh-token';
    mockStore._USER_INFO = { first_name: 'Kavita' };

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(jsonResponse(401, { success: false }))
      .mockResolvedValueOnce(jsonResponse(401, { success: false }));

    const result = await apiClient('customers/profile/', { method: 'GET' });

    expect(result.logout).toBe(true);
    expect(mockStore._USER_INFO).toEqual({ first_name: 'Kavita' });
    expect(mockStore._REFRESH_TOKEN).toBe('refresh-token');
  });

  it('refreshes before the request when the stored access token is already expired', async () => {
    const expiredJwt = `aaa.${Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url')}.sig`;
    mockStore._TOKEN = expiredJwt;
    mockStore._REFRESH_TOKEN = 'refresh-token';
    mockStore._USER_INFO = { first_name: 'Kavita' };

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          data: { access: 'new-access', refresh: 'new-refresh' },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          success: true,
          data: { first_name: 'Kavita' },
        }),
      );

    const result = await apiClient('customers/profile/', { method: 'GET' });

    expect(result.success).toBe(true);
    expect(mockStore._TOKEN).toBe('new-access');
    expect(mockStore._USER_INFO).toEqual({ first_name: 'Kavita' });
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe(
      'https://example.test/user/token/refresh/',
    );
    expect((global.fetch as jest.Mock).mock.calls[1][1].headers.Authorization).toBe(
      'Bearer new-access',
    );
  });
});
