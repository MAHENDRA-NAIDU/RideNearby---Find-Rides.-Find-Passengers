import { api } from './api';
import { ApiResponse } from '../types';

export type ReportStatus = 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';
export type ReportReason =
  | 'RUDE_BEHAVIOUR'
  | 'OVERCHARGING'
  | 'SAFETY_CONCERN'
  | 'FAKE_LOCATION'
  | 'INAPPROPRIATE_CONTENT'
  | 'OTHER';

export interface ReportItem {
  id: string;
  reporterId: string;
  reportedUserId?: string | null;
  relatedVehicleId?: string | null;
  relatedPinId?: string | null;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  adminNotes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReportsListResponse {
  reports: ReportItem[];
  total: number;
}

export const reportService = {
  async listReports(params?: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<ReportsListResponse> {
    const response = await api.get<ApiResponse<ReportsListResponse>>('/reports/admin', {
      params,
    });
    return response.data.data;
  },

  async getReport(reportId: string): Promise<ReportItem> {
    const response = await api.get<ApiResponse<{ report: ReportItem }>>(`/reports/admin/${reportId}`);
    return response.data.data.report;
  },

  async updateReportStatus(
    reportId: string,
    status: ReportStatus,
    adminNotes?: string
  ): Promise<ReportItem> {
    const response = await api.patch<ApiResponse<{ report: ReportItem }>>(
      `/reports/admin/${reportId}`,
      { status, adminNotes }
    );
    return response.data.data.report;
  },
};

export default reportService;

