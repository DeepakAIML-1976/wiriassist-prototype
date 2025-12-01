// components/ContractorRegistrationDialog.tsx
'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Box,
  Alert,
  Typography,
  CircularProgress,
} from '@mui/material';

type Props = {
  open: boolean;
  onClose: (opts?: { verified?: boolean; contractorId?: string }) => void;
};

export default function ContractorRegistrationDialog({ open, onClose }: Props) {
  // Form fields
  const [form, setForm] = useState({
    full_name: '',
    business_name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    experience_years: '',
    specialization: '',
    portfolio_url: '',
  });

  // Flow state
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'form' | 'otp' | 'done'>('form');
  const [contractorId, setContractorId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendDisabled, setResendDisabled] = useState(false);
  const [resendTimer, setResendTimer] = useState<number>(0);

  useEffect(() => {
    if (!open) {
      // Reset dialog state when closed
      setForm({
        full_name: '',
        business_name: '',
        phone: '',
        email: '',
        address: '',
        city: '',
        state: '',
        pincode: '',
        experience_years: '',
        specialization: '',
        portfolio_url: '',
      });
      setStep('form');
      setContractorId(null);
      setMessage(null);
      setOtp('');
      setResendDisabled(false);
      setResendTimer(0);
      setLoading(false);
      setOtpLoading(false);
    }
  }, [open]);

  // Resend timer countdown
  useEffect(() => {
    if (resendTimer <= 0) {
      setResendDisabled(false);
      return;
    }
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  // Helper: update form fields
  function updateField<K extends keyof typeof form>(key: K, value: string) {
    setForm((s) => ({ ...s, [key]: value }));
  }

  // Submit registration: calls /api/contractors/register
  async function handleRegister(e?: React.FormEvent) {
    e?.preventDefault();
    setMessage(null);

    if (!form.full_name.trim() || !form.phone.trim()) {
      setMessage('Please enter full name and phone (with country code).');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/contractors/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          business_name: form.business_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          pincode: form.pincode.trim(),
          experience_years: form.experience_years ? Number(form.experience_years) : undefined,
          specialization: form.specialization, // server normalizes csv/array
          portfolio_url: form.portfolio_url.trim(),
        }),
      });

      const j = await res.json();
      if (!res.ok) {
        console.error('Register error', j);
        setMessage(j?.error || 'Registration failed');
        setLoading(false);
        return;
      }

      // Expect { success: true, contractorId }
      setContractorId(String(j.contractorId || j.contractorId === 0 ? j.contractorId : ''));
      setStep('otp');
      setMessage('OTP sent via WhatsApp. Enter the code below.');
      // set resend cooldown (e.g., 60s)
      setResendDisabled(true);
      setResendTimer(60);
    } catch (err: any) {
      console.error('Register unexpected', err);
      setMessage(err.message || 'Unexpected error');
    } finally {
      setLoading(false);
    }
  }

  // Verify OTP: calls /api/contractors/verify-otp
  async function handleVerifyOtp() {
    if (!contractorId) {
      setMessage('Missing contractor id; please re-register.');
      return;
    }
    if (!otp || otp.trim().length === 0) {
      setMessage('Please enter the OTP.');
      return;
    }

    setOtpLoading(true);
    setMessage(null);
    try {
      const res = await fetch('/api/contractors/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractorId,
          phone: form.phone.trim(),
          code: otp.trim(),
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        console.error('Verify OTP error', j);
        setMessage(j?.error || 'OTP verification failed');
        setOtpLoading(false);
        return;
      }

      // success
      setStep('done');
      setMessage('Verified — contractor registration completed.');
      // optionally pass info back to parent
      onClose({ verified: true, contractorId });
    } catch (err: any) {
      console.error('Verify unexpected', err);
      setMessage(err.message || 'Unexpected error verifying OTP');
    } finally {
      setOtpLoading(false);
    }
  }

  // Resend OTP: lightweight implementation calls Verify send via register endpoint again.
  // NOTE: If backend supports a dedicated resend endpoint, change this URL accordingly.
  async function handleResendOtp() {
    if (resendDisabled) return;
    // If we have contractorId and backend supports a resend-only route, call that.
    // For now re-use register call with minimal payload to trigger Verify send.
    setMessage(null);
    setResendDisabled(true);
    setResendTimer(60);
    try {
      // If you prefer a dedicated endpoint, replace '/api/contractors/register' with '/api/contractors/resend-otp'
      const res = await fetch('/api/contractors/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // include minimal identifying data; the backend should ideally support resending for existing contractor
          full_name: form.full_name.trim() || ' ',
          phone: form.phone.trim(),
          // include contractorId if your backend honors it for resends
          contractorId,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        console.error('Resend OTP error', j);
        setMessage(j?.error || 'Failed to resend OTP');
        return;
      }
      setMessage('OTP resent. Check WhatsApp.');
    } catch (err: any) {
      console.error('Resend unexpected', err);
      setMessage(err.message || 'Unexpected error while resending OTP');
    } finally {
      // start cooldown timer already started above
    }
  }

  return (
    <Dialog open={open} onClose={() => onClose()} fullWidth maxWidth="sm">
      <DialogTitle>Contractor Registration</DialogTitle>

      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {message && <Alert severity="info">{message}</Alert>}

        {step === 'form' && (
          <Box component="form" onSubmit={handleRegister} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <TextField
              label="Full name"
              required
              value={form.full_name}
              onChange={(e) => updateField('full_name', e.target.value)}
              size="small"
            />
            <TextField
              label="Business name"
              value={form.business_name}
              onChange={(e) => updateField('business_name', e.target.value)}
              size="small"
            />
            <TextField
              label="Phone (include country code, e.g. +91...)"
              required
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              size="small"
            />
            <TextField label="Email" value={form.email} onChange={(e) => updateField('email', e.target.value)} size="small" />
            <TextField label="City" value={form.city} onChange={(e) => updateField('city', e.target.value)} size="small" />
            <TextField
              label="Experience (years)"
              type="number"
              value={form.experience_years}
              onChange={(e) => updateField('experience_years', e.target.value)}
              size="small"
            />
            <TextField
              label="Specialization (comma separated)"
              value={form.specialization}
              onChange={(e) => updateField('specialization', e.target.value)}
              size="small"
            />
            <TextField
              label="Portfolio URL"
              value={form.portfolio_url}
              onChange={(e) => updateField('portfolio_url', e.target.value)}
              size="small"
            />

            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 1 }}>
              <Button onClick={() => onClose()} variant="text">
                Cancel
              </Button>
              <Button type="submit" variant="contained" disabled={loading}>
                {loading ? <CircularProgress size={18} /> : 'Register & Send OTP'}
              </Button>
            </Box>
          </Box>
        )}

        {step === 'otp' && (
          <>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              Enter the 6-digit OTP sent to {form.phone}
            </Typography>

            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <TextField
                label="OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                size="small"
                sx={{ flex: '0 0 160px' }}
              />
              <Button variant="contained" onClick={handleVerifyOtp} disabled={otpLoading}>
                {otpLoading ? <CircularProgress size={18} /> : 'Verify OTP'}
              </Button>

              <Box sx={{ ml: 2 }}>
                <Button variant="text" onClick={handleResendOtp} disabled={resendDisabled}>
                  Resend OTP{resendDisabled ? ` (${resendTimer}s)` : ''}
                </Button>
              </Box>
            </Box>

            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
              <Button onClick={() => { setStep('form'); }} variant="text">
                Edit details
              </Button>
            </Box>
          </>
        )}

        {step === 'done' && (
          <Box>
            <Alert severity="success">Contractor verified successfully.</Alert>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        {step !== 'done' && (
          <Button onClick={() => onClose()} variant="text">
            Close
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
