export type PasswordStrengthLevel = 'weak' | 'medium' | 'strong'

export type PasswordRequirementKind = 'required' | 'recommended'

export type PasswordRequirementKey =
  | 'minLength'
  | 'notContainsUsername'
  | 'mixedCase'
  | 'hasNumber'
  | 'hasSymbol'
  | 'longLength'

export interface PasswordRequirementItem {
  key: PasswordRequirementKey
  label: string
  kind: PasswordRequirementKind
  met: boolean
}

export interface PasswordStrengthResult {
  level: PasswordStrengthLevel
  label: 'Lemah' | 'Sedang' | 'Kuat'
  isAcceptable: boolean
  score: 1 | 2 | 3
  requiredMet: boolean
  recommendedCount: number
  requirements: ReadonlyArray<PasswordRequirementItem>
}

export function evaluatePasswordStrength(
  password: string,
  username?: string,
): PasswordStrengthResult {
  const trimmedUsername = (username ?? '').trim().toLowerCase()
  const lowerPassword = password.toLowerCase()

  const minLength = password.length >= 8
  const notContainsUsername =
    password.length > 0 &&
    (trimmedUsername.length === 0 || !lowerPassword.includes(trimmedUsername))

  const mixedCase = /[a-z]/.test(password) && /[A-Z]/.test(password)
  const hasNumber = /\d/.test(password)
  const hasSymbol = /[^A-Za-z0-9]/.test(password)
  const longLength = password.length >= 12

  const requirements: ReadonlyArray<PasswordRequirementItem> = [
    {
      key: 'minLength',
      label: 'Minimal 8 karakter',
      kind: 'required',
      met: minLength,
    },
    {
      key: 'notContainsUsername',
      label: 'Tidak sama dengan atau mengandung username',
      kind: 'required',
      met: notContainsUsername,
    },
    {
      key: 'mixedCase',
      label: 'Kombinasi huruf besar dan huruf kecil',
      kind: 'recommended',
      met: mixedCase,
    },
    {
      key: 'hasNumber',
      label: 'Mengandung angka',
      kind: 'recommended',
      met: hasNumber,
    },
    {
      key: 'hasSymbol',
      label: 'Mengandung simbol',
      kind: 'recommended',
      met: hasSymbol,
    },
    {
      key: 'longLength',
      label: '12 karakter atau lebih',
      kind: 'recommended',
      met: longLength,
    },
  ]

  const requiredMet = minLength && notContainsUsername
  const recommendedCount = [mixedCase, hasNumber, hasSymbol, longLength].filter(
    Boolean,
  ).length

  if (!requiredMet) {
    return {
      level: 'weak',
      label: 'Lemah',
      isAcceptable: false,
      score: 1,
      requiredMet,
      recommendedCount,
      requirements,
    }
  }

  if (recommendedCount >= 3) {
    return {
      level: 'strong',
      label: 'Kuat',
      isAcceptable: true,
      score: 3,
      requiredMet,
      recommendedCount,
      requirements,
    }
  }

  return {
    level: 'medium',
    label: 'Sedang',
    isAcceptable: true,
    score: 2,
    requiredMet,
    recommendedCount,
    requirements,
  }
}
