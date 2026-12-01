import { Injectable } from '@angular/core';
import { authRequest } from './api-request';
import { API_BASE_URL } from '../config/api.config';
import { getAuthToken } from './auth-storage';
import { DriverStatus } from './user.service';

export interface DriverInfo {
  licenseNumber: string | null;
  licenseExpirationDate: string | null; // 'YYYY-MM-DD'
  licenseIssueDate: string | null; // 'YYYY-MM-DD'
  licenseDescription: string | null;
  licensePictureUrl: string | null; // nome do arquivo no servidor
  vehicleModel: string | null;
  vehicleBrand: string | null;
  vehicleYear: string | null;
  vehicleMiles: number | null;
  vehicleColor: string | null;
  homeAddress: string | null;
  homeLat: number | null;
  homeLng: number | null;
  status?: DriverStatus;
}

@Injectable({ providedIn: 'root' })
export class DriverService {
  /** Dados de motorista do usuário, ou null se ele ainda não se cadastrou. */
  async get(): Promise<DriverInfo | null> {
    const res = await authRequest<{ driver: DriverInfo | null }>('/driver', 'GET');
    return res.driver;
  }

  /** Envia o cadastro. Ele sempre fica pendente de aprovação. */
  async save(info: DriverInfo): Promise<DriverInfo | null> {
    const res = await authRequest<{ driver: DriverInfo | null }>('/driver', 'PUT', info);
    return res.driver;
  }

  /** Envia a foto da driver license (data URL) e devolve o nome do arquivo salvo. */
  async uploadLicensePicture(dataUrl: string): Promise<string> {
    const res = await authRequest<{ fileName: string }>('/driver/license-picture', 'POST', { image: dataUrl });
    return res.fileName;
  }

  /**
   * URL para exibir a foto da driver license. A tag <img> não envia o header
   * Authorization, então o token vai na query string.
   */
  licensePictureUrl(fileName: string): string {
    return `${API_BASE_URL}/driver/license-picture/${fileName}?token=${getAuthToken() ?? ''}`;
  }
}