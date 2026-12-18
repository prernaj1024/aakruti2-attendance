// Utilities
export { cn } from "./lib/cn";
export type { LinkComponent, StatusTone } from "./lib/types";

// Primitives
export { Button, buttonVariants, type ButtonProps } from "./components/button";
export { IconButton, type IconButtonProps } from "./components/icon-button";
export { Spinner, type SpinnerProps } from "./components/spinner";
export {
  Input,
  Textarea,
  Select,
  type InputProps,
  type TextareaProps,
  type SelectProps,
} from "./components/input";
export { FormField, Label, type FormFieldProps, type LabelProps } from "./components/form-field";
export { CodeInput, PasswordInput, type CodeInputProps, type PasswordInputProps } from "./components/secret-inputs";
export { OtpInput, ProgressDashes, type OtpInputProps, type ProgressDashesProps } from "./components/otp-input";
export { Switch, Checkbox, RadioGroup, RadioItem, type SwitchProps } from "./components/controls";
export {
  StatusPill,
  Badge,
  Avatar,
  initialsOf,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
  Divider,
  Skeleton,
  ProgressBar,
  type StatusPillProps,
  type BadgeProps,
  type AvatarProps,
  type ProgressBarProps,
} from "./components/display";
export { LogoMark, Wordmark, type LogoMarkProps } from "./components/brand";

// Overlays & feedback
export { Dialog, ConfirmDialog, type DialogProps, type ConfirmDialogProps } from "./components/dialog";
export { Alert, EmptyState, type AlertProps, type EmptyStateProps } from "./components/feedback";

// Composites
export { PageHeader, StatCard, type PageHeaderProps, type StatCardProps } from "./components/layout";
export { Stepper, type StepperProps } from "./components/stepper";
export { FilterChips, type FilterChip, type FilterChipsProps } from "./components/filter-chips";
export { Pagination, pageWindow, type PaginationProps, type PaginationLabels } from "./components/pagination";
export { DataTable, type DataTableColumn, type DataTableProps } from "./components/data-table";
export {
  BottomNav,
  Sidebar,
  LanguageSwitch,
  type NavItem,
  type BottomNavProps,
  type SidebarProps,
  type LanguageSwitchProps,
  type Locale,
} from "./components/navigation";

// Icons
export * from "./icons";
