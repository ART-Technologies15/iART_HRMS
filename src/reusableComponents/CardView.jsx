const Card = ({ children, className = "", title, action, ...rest }) => {
  return (
    <div
      className={`card bg-white text-slate-800 dark:bg-[#18181b] dark:text-zinc-100 ${className}`}
      {...rest}
    >
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-[#33333a]">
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
};

export default Card;
