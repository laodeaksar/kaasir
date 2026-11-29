import type { ReactNode } from 'react'
import { Button } from '@/components/atoms/Button'
import type { ButtonProps } from '@/components/atoms/Button'

export interface HeaderButtonProps extends Omit<ButtonProps, 'leftIcon'> {
  icon?: ReactNode
}

export function HeaderButton({
  icon,
  variant = 'primary',
  size = 'md',
  children,
  ...props
}: HeaderButtonProps) {
  return (
    <Button variant={variant} size={size} leftIcon={icon} {...props}>
      {children}
    </Button>
  )
}
