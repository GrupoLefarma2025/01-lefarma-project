export interface ErrorDetail {
  code: string;
  description: string;
  field?: string | null;
}

export interface ApiResponse<T = unknown> {
  data: T;
  message: string;
  success: boolean;
  errors?: ErrorDetail[];
}

export interface ApiError {
  message: string;
  errors?: ErrorDetail[];
  statusCode: number;
}

export interface PaginatedResponse<T = unknown> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Página del backend de bandejas: `items`, conteo total y página 1-based. */
export interface PagedResult<T = unknown> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
