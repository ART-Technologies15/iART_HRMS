
import * as React from "react";

function Card({
  children,
  className = "",
  size = "default",
  title,
  action,
  ...props
}) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={`
        group/card flex flex-col gap-4 overflow-hidden
        rounded-xl bg-white py-4 text-sm text-slate-800
        shadow-sm ring-1 ring-slate-200
        dark:bg-[#18181b] dark:text-zinc-100 dark:ring-[#33333a]
        ${size === "sm" ? "gap-3 py-3" : ""}
        ${className}
      `}
      {...props}
    >
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 pb-3 dark:border-[#33333a]">
          {title && (
            <h3 className="text-base font-semibold text-slate-800 dark:text-zinc-100">
              {title}
            </h3>
          )}
          {action}
        </div>
      )}

      {children}
    </div>
  );
}

function CardHeader({ className = "", ...props }) {
  return (
    <div
      data-slot="card-header"
      className={`grid auto-rows-min items-start gap-1 px-4 ${className}`}
      {...props}
    />
  );
}

function CardTitle({ className = "", ...props }) {
  return (
    <div
      data-slot="card-title"
      className={`text-base font-semibold leading-snug ${className}`}
      {...props}
    />
  );
}

function CardDescription({ className = "", ...props }) {
  return (
    <div
      data-slot="card-description"
      className={`text-sm text-slate-500 dark:text-zinc-400 ${className}`}
      {...props}
    />
  );
}

function CardAction({ className = "", ...props }) {
  return (
    <div
      data-slot="card-action"
      className={`col-start-2 row-span-2 row-start-1 justify-self-end ${className}`}
      {...props}
    />
  );
}

function CardContent({ className = "", ...props }) {
  return (
    <div
      data-slot="card-content"
      className={`px-4 ${className}`}
      {...props}
    />
  );
}

function CardFooter({ className = "", ...props }) {
  return (
    <div
      data-slot="card-footer"
      className={`flex items-center border-t border-slate-200 bg-slate-50 p-4 dark:border-[#33333a] dark:bg-[#202024] ${className}`}
      {...props}
    />
  );
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
};

export default Card;
