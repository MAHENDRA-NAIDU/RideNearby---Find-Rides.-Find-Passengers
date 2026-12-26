import React, { useState } from 'react';
import { ShieldCheck, Clock, XCircle, Upload, Camera, Car, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../services/api';
import { compressImageFile } from '../../utils/imageUpload';
import Button from '../common/Button';
import Badge from '../common/Badge';

export interface DriverKycProfile {
  id: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  licenseNumber?: string | null;
  licenseFrontUrl?: string | null;
  licenseBackUrl?: string | null;
  selfieUrl?: string | null;
  rejectionReason?: string | null;
}

export interface DriverVehicleRecord {
  id: string;
  vehicleType: 'AUTO_RICKSHAW' | 'TAXI' | 'CAB' | 'BIKE' | 'MINIBUS' | 'OTHER';
  registrationNumber: string;
  capacity?: number;
  rcPhotoUrl?: string | null;
  vehiclePhotoUrl?: string | null;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  isActive: boolean;
  rejectionReason?: string | null;
}

interface DriverKycPanelProps {
  driverProfile: DriverKycProfile | null;
  vehicles: DriverVehicleRecord[];
  onSubmitted: () => Promise<void>;
}

export const DriverKycPanel: React.FC<DriverKycPanelProps> = ({
  driverProfile,
  vehicles,
  onSubmitted,
}) => {
  const [licenseNumber, setLicenseNumber] = useState(driverProfile?.licenseNumber || '');
  const [licenseFrontDataUrl, setLicenseFrontDataUrl] = useState(driverProfile?.licenseFrontUrl || '');
  const [licenseBackDataUrl, setLicenseBackDataUrl] = useState(driverProfile?.licenseBackUrl || '');
  const [selfieDataUrl, setSelfieDataUrl] = useState(driverProfile?.selfieUrl || '');

  const [vehicleType, setVehicleType] = useState<'AUTO_RICKSHAW' | 'TAXI' | 'CAB' | 'BIKE'>('AUTO_RICKSHAW');
  const [regNumber, setRegNumber] = useState('');
  const [capacity, setCapacity] = useState(3);
  const [rcPhotoDataUrl, setRcPhotoDataUrl] = useState('');
  const [vehiclePhotoDataUrl, setVehiclePhotoDataUrl] = useState('');

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmittingKyc, setIsSubmittingKyc] = useState(false);
  const [isSubmittingVehicle, setIsSubmittingVehicle] = useState(false);

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, 900, 0.85);
      setter(compressed);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to read image file.');
    }
  };

  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (licenseNumber.trim().length < 6) {
      setErrorMsg('Please enter a valid Driving License number.');
      return;
    }
    if (!licenseFrontDataUrl) {
      setErrorMsg('Please upload the front photo of your Driving License.');
      return;
    }
    if (!selfieDataUrl) {
      setErrorMsg('Please upload a clear selfie photo.');
      return;
    }

    setIsSubmittingKyc(true);
    try {
      await api.post('/drivers/kyc', {
        licenseNumber: licenseNumber.trim(),
        licenseFrontDataUrl,
        ...(licenseBackDataUrl ? { licenseBackDataUrl } : {}),
        selfieDataUrl,
      });
      setSuccessMsg('Driver KYC documents uploaded and sent for admin verification.');
      await onSubmitted();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || err?.message || 'Failed to submit KYC documents.');
    } finally {
      setIsSubmittingKyc(false);
    }
  };

  const handleVehicleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!driverProfile) {
      setErrorMsg('Please submit your Driver KYC details first before adding a vehicle.');
      return;
    }
    if (regNumber.trim().length < 5) {
      setErrorMsg('Please enter a valid Vehicle Registration Number (e.g. AP 39 AB 1234).');
      return;
    }
    if (!rcPhotoDataUrl || !vehiclePhotoDataUrl) {
      setErrorMsg('Please upload both your Vehicle RC photo and a clear Vehicle photo showing the plate.');
      return;
    }

    setIsSubmittingVehicle(true);
    try {
      await api.post('/vehicles/register', {
        vehicleType,
        registrationNumber: regNumber.trim(),
        capacity,
        rcPhotoDataUrl,
        vehiclePhotoDataUrl,
      });
      setRegNumber('');
      setRcPhotoDataUrl('');
      setVehiclePhotoDataUrl('');
      setSuccessMsg('Vehicle registered and sent for admin approval.');
      await onSubmitted();
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || err?.message || 'Failed to register vehicle.');
    } finally {
      setIsSubmittingVehicle(false);
    }
  };

  const driverVerified = driverProfile?.verificationStatus === 'VERIFIED';
  const hasVerifiedVehicle = vehicles.some((v) => v.verificationStatus === 'VERIFIED' && v.isActive);

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="p-6 rounded-3xl bg-white border border-warmbrown-500/20 shadow-elevated space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-forest-900 text-cream-100 flex items-center justify-center shrink-0">
              {driverProfile?.verificationStatus === 'REJECTED' ? (
                <XCircle className="w-6 h-6 text-red-400" />
              ) : driverVerified && hasVerifiedVehicle ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              ) : (
                <Clock className="w-6 h-6 text-amber-300" />
              )}
            </div>
            <div>
              <h2 className="font-serif text-xl font-bold text-forest-900">
                Driver Verification (KYC) Required
              </h2>
              <p className="text-xs text-warmbrown-500">
                To keep passengers safe, you must upload your Driving License, Selfie, and Vehicle RC. Only verified drivers can go ON DUTY.
              </p>
            </div>
          </div>

          <Badge
            variant={
              driverProfile?.verificationStatus === 'VERIFIED'
                ? 'olive'
                : driverProfile?.verificationStatus === 'REJECTED'
                ? 'cherry'
                : 'cream'
            }
            size="md"
          >
            Driver: {driverProfile?.verificationStatus || 'NOT SUBMITTED'}
          </Badge>
        </div>

        {driverProfile?.verificationStatus === 'REJECTED' && driverProfile.rejectionReason && (
          <div className="p-3.5 rounded-xl bg-cherry-600/10 border border-cherry-600/25 text-xs font-semibold text-cherry-700">
            Rejection reason: {driverProfile.rejectionReason} — Please fix and resubmit below.
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-cherry-600/10 border border-cherry-600/30 text-xs font-semibold text-cherry-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-olive-600/15 border border-olive-600/30 text-xs font-semibold text-olive-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Step 1: Driver Identity & Driving License */}
        <form
          onSubmit={handleKycSubmit}
          className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-lg font-bold text-forest-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-olive-600" />
              <span>1. Driving License &amp; Selfie</span>
            </h3>
            {driverVerified && <Badge variant="olive" size="sm">Approved</Badge>}
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                Driving License (DL) Number
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                placeholder="e.g. AP39 20200012345"
                disabled={driverVerified}
                className="w-full px-3.5 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 font-mono font-bold text-sm text-forest-900 disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="p-3 rounded-2xl border border-dashed border-warmbrown-500/40 bg-cream-100/40 hover:bg-cream-100 cursor-pointer text-center space-y-1.5">
                {licenseFrontDataUrl ? (
                  <img src={licenseFrontDataUrl} alt="DL Front" className="w-full h-20 object-cover rounded-lg" />
                ) : (
                  <Upload className="w-5 h-5 mx-auto text-warmbrown-500" />
                )}
                <span className="block text-[11px] font-bold text-forest-900">DL Front *</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={driverVerified}
                  onChange={(e) => handleFilePick(e, setLicenseFrontDataUrl)}
                  className="hidden"
                />
              </label>

              <label className="p-3 rounded-2xl border border-dashed border-warmbrown-500/40 bg-cream-100/40 hover:bg-cream-100 cursor-pointer text-center space-y-1.5">
                {licenseBackDataUrl ? (
                  <img src={licenseBackDataUrl} alt="DL Back" className="w-full h-20 object-cover rounded-lg" />
                ) : (
                  <Upload className="w-5 h-5 mx-auto text-warmbrown-500" />
                )}
                <span className="block text-[11px] font-bold text-forest-900">DL Back</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={driverVerified}
                  onChange={(e) => handleFilePick(e, setLicenseBackDataUrl)}
                  className="hidden"
                />
              </label>

              <label className="p-3 rounded-2xl border border-dashed border-warmbrown-500/40 bg-cream-100/40 hover:bg-cream-100 cursor-pointer text-center space-y-1.5">
                {selfieDataUrl ? (
                  <img src={selfieDataUrl} alt="Selfie" className="w-full h-20 object-cover rounded-lg" />
                ) : (
                  <Camera className="w-5 h-5 mx-auto text-warmbrown-500" />
                )}
                <span className="block text-[11px] font-bold text-forest-900">Live Selfie *</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  disabled={driverVerified}
                  onChange={(e) => handleFilePick(e, setSelfieDataUrl)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {!driverVerified && (
            <Button type="submit" variant="primary" size="md" className="w-full font-bold" isLoading={isSubmittingKyc}>
              {driverProfile ? 'Update & Resubmit KYC' : 'Submit Driver KYC'}
            </Button>
          )}
        </form>

        {/* Step 2: Vehicle Registration & RC Photo */}
        <div className="bg-white rounded-3xl border border-warmbrown-500/20 shadow-elevated p-6 space-y-4">
          <h3 className="font-serif text-lg font-bold text-forest-900 flex items-center gap-2">
            <Car className="w-5 h-5 text-forest-900" />
            <span>2. Vehicle &amp; RC Verification</span>
          </h3>

          {vehicles.length > 0 && (
            <div className="space-y-2">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="p-3 rounded-2xl bg-cream-100/70 border border-warmbrown-500/15 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-forest-900 block">{v.registrationNumber}</span>
                    <span className="text-[11px] text-warmbrown-500">
                      {v.vehicleType.replace('_', ' ')} · {v.capacity || 3} seats
                    </span>
                    {v.verificationStatus === 'REJECTED' && v.rejectionReason && (
                      <span className="block text-[11px] text-cherry-600 font-semibold mt-0.5">
                        Rejected: {v.rejectionReason}
                      </span>
                    )}
                  </div>
                  <Badge
                    variant={
                      v.verificationStatus === 'VERIFIED'
                        ? 'olive'
                        : v.verificationStatus === 'REJECTED'
                        ? 'cherry'
                        : 'cream'
                    }
                    size="sm"
                  >
                    {v.verificationStatus}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          {!hasVerifiedVehicle && (
            <form onSubmit={handleVehicleSubmit} className="space-y-3 text-xs pt-2 border-t border-warmbrown-500/10">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                    Vehicle Type
                  </label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 font-semibold text-forest-900"
                  >
                    <option value="AUTO_RICKSHAW">Auto Rickshaw</option>
                    <option value="CAB">Cab / Car</option>
                    <option value="TAXI">Taxi</option>
                    <option value="BIKE">Bike / Scooter</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                    Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 font-bold text-forest-900"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-warmbrown-500 uppercase text-[10px] block mb-1">
                  Vehicle Registration Number (Plate)
                </label>
                <input
                  type="text"
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. AP 39 AB 1234"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-warmbrown-500/25 bg-cream-100/50 font-mono font-bold text-sm text-forest-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="p-3 rounded-2xl border border-dashed border-warmbrown-500/40 bg-cream-100/40 hover:bg-cream-100 cursor-pointer text-center space-y-1.5">
                  {rcPhotoDataUrl ? (
                    <img src={rcPhotoDataUrl} alt="RC Photo" className="w-full h-20 object-cover rounded-lg" />
                  ) : (
                    <Upload className="w-5 h-5 mx-auto text-warmbrown-500" />
                  )}
                  <span className="block text-[11px] font-bold text-forest-900">RC Book Photo *</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePick(e, setRcPhotoDataUrl)}
                    className="hidden"
                  />
                </label>

                <label className="p-3 rounded-2xl border border-dashed border-warmbrown-500/40 bg-cream-100/40 hover:bg-cream-100 cursor-pointer text-center space-y-1.5">
                  {vehiclePhotoDataUrl ? (
                    <img src={vehiclePhotoDataUrl} alt="Vehicle Photo" className="w-full h-20 object-cover rounded-lg" />
                  ) : (
                    <Camera className="w-5 h-5 mx-auto text-warmbrown-500" />
                  )}
                  <span className="block text-[11px] font-bold text-forest-900">Vehicle + Plate *</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePick(e, setVehiclePhotoDataUrl)}
                    className="hidden"
                  />
                </label>
              </div>

              <Button type="submit" variant="primary" size="md" className="w-full font-bold" isLoading={isSubmittingVehicle}>
                Register Vehicle for Review
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default DriverKycPanel;
