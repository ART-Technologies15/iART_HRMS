import { useCallback, useState } from "react";
import Button from "../../reusableComponents/Button";
import FeedbackModal from "./FeedbackModal";

const FeedbackButton = ({
  label = "Give Feedback",
  variant = "primary",
  className = "",
  ...rest
}) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <Button
        variant={variant}
        className={`
          cursor-pointer
          !bg-slate-100 !text-slate-700
          hover:!bg-slate-200
          dark:!bg-zinc-800 dark:!text-zinc-200
          dark:hover:!bg-zinc-700
          transition-colors
          ${className}
        `}
        onClick={() => setOpen(true)}
        {...rest}
      >
        <span>{label}</span>
      </Button>

      <FeedbackModal isOpen={open} onClose={close} />
    </>
  );
};

export default FeedbackButton;