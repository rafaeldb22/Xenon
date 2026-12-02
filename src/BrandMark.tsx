export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 128 128" width={32} height={32} aria-hidden="true">
      <rect x="3" y="3" width="122" height="122" rx="33" fill="#201936" />
      <path className="brand-stroke" pathLength={1} d="M37 37l54 54" stroke="#ad9aff" />
      <path className="brand-stroke" pathLength={1} d="M91 37 37 91" stroke="#ad9aff" />
      <path className="brand-tip" d="M91 37 76 52" stroke="#e0d6ff" />
    </svg>
  )
}
