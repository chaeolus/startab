// Navigation controls share a 16 px grid. Filled glyphs retain their weight at 1x.
function line(shape){
  return function Icon({size=16}){
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16"
      fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
      style={{strokeWidth:1.15}}>{shape}</svg>
  }
}

export const InboxIcon=line(<path d="M14 5.5V2.6Q14 1.6 13 1.6H3Q2 1.6 2 2.6v10.8q0 1 1 1h10q1 0 1-1V8.5M2 10h2l2.4 2h3.2l2.4-2h2M5 4.6h6M5 7h6M6.8 9.5h2.4"/>)
export const MenuIcon=line(<path d="M1.5 3.5h13m-13 4.5h13m-13 4.5h13"/>)
export const PanelIcon=line(<path d="M1 2.5q0-1 1-1h3q1 0 1 1v3q0 1-1 1H2q-1 0-1-1zm0 8q0-1 1-1h3q1 0 1 1v3q0 1-1 1H2q-1 0-1-1zm8 0q0-1 1-1h3q1 0 1 1v3q0 1-1 1h-3q-1 0-1-1zM11.4 1l3.5 3.5-3.5 3.4-3.5-3.4z"/>)
export const PreferencesIcon=line(<path d="M10 14H2q-1.4 0-1-1.4.1-.6 1-1L6.5 9a3.5 3.5 0 0 1-1.6-3V4.5a3 3 0 0 1 6 0V6q0 1.9-1.7 3m2.3 1.5h2.4l1.1 1.9-1.1 2h-2.4l-1.1-2Z"/>)
export const PasswordIcon=line(<path d="M3.6 6a4.4 4.4 0 0 1 8.8 0M3.5 6h9q2 0 2 2v4.5q0 2-2 2h-9q-2 0-2-2V8q0-2 2-2ZM8 9.5v1.6"/>)
export const BackupIcon=line(<path d="M4.5 12a3.5 3.5 0 0 1-.2-7 3.8 3.8 0 0 1 7.4 0 3.5 3.5 0 0 1-.2 7M8 7.8v6.3m-2.4-2.3L8 14.2l2.4-2.4"/>)
export const FindIcon=line(<path d="M11.5 9.4A5.6 5.6 0 1 0 9 12m1.8-1.5L15 15"/>)
export const RefreshIcon=line(<path d="M2 6a6.4 6.4 0 0 1 12 0M1.8 3.8V6H4m10 4a6.4 6.4 0 0 1-12 0m12.2 2.2V10H12"/>)
export const CollapseIcon=line(<path d="m2.5 2 6 6-6 6m9-12v12"/>)
export const EnterIcon=line(<path d="M13 3v3.3A3.7 3.7 0 0 1 9.3 10H3m2.1-2.1L3 10l2.1 2.1"/>)
export const CopyIcon=line(<path d="M3 12H1.5V1.5H12V3M5 5h9.5v9.5H5zM7 7.6h5.5M7 10h5.5M7 12.3h5.5"/>)
export const DeleteIcon=line(<path d="M1.5 4h13M5.5 2.5q0-1.3 1.3-1.3h2.4q1.3 0 1.3 1.3M2.8 5.6v7.7q0 1.2 1.2 1.2h8q1.2 0 1.2-1.2V5.6M5.4 6.6v5M8 6.6v5m2.6-5v5"/>)
export const EditIcon=line(<path d="M8 2H4Q1.5 2 1.5 4.5V12Q1.5 14.5 4 14.5h8q2.5 0 2.5-2.5V8M5 11V8.4l7.3-7.3 2.6 2.6L7.6 11z"/>)
export const AddLinkIcon=line(<path d="M2.6 3q0-1.5 1.5-1.5h7.8q1.5 0 1.5 1.5v11.5L8 12l-5.4 2.5zM5.5 6.8h5M8 4.3v5"/>)
export const QuestionIcon=line(<><circle cx="8" cy="8" r="7"/><path d="M5.9 6a2.1 2 0 1 1 3.3 1.6Q8 8.3 8 9.5M8 11.7v.1"/></>)
export const ConfirmIcon=line(<path d="M.8 7.4 6 12.5 15.2 3.5"/>)
export const CancelIcon=line(<path d="M2.4 2.4 13.6 13.6M13.6 2.4 2.4 13.6"/>)
export const BackIcon=line(<path d="M4 1.7 1.5 4.2 4 6.7M1.8 4.2H9a5.1 5.1 0 1 1 0 10.2H4.5"/>)

export function GripIcon(){
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    {[3.8,8,12.2].map(y=><g key={y}><circle cx="5.9" cy={y} r="1.16"/><circle cx="10.1" cy={y} r="1.16"/></g>)}
  </svg>
}
export function MoreIcon(){
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    {[3.8,8,12.2].map(x=><circle key={x} cx={x} cy="8" r="1.4"/>)}
  </svg>
}
export function AddModuleIcon(){
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <rect x="3.4" y="1" width="9.2" height="1.2" rx=".6"/>
    <rect x="2.4" y="3" width="11.2" height="1.2" rx=".6"/>
    <path fillRule="evenodd" d="M3.6 5h8.8a2.2 2.2 0 0 1 2.2 2.2v5.8a2.2 2.2 0 0 1-2.2 2.2H3.6A2.2 2.2 0 0 1 1.4 13V7.2A2.2 2.2 0 0 1 3.6 5Zm3.5 4.2H5.5a.9.9 0 1 0 0 1.8h1.6v1.6a.9.9 0 1 0 1.8 0V11h1.6a.9.9 0 1 0 0-1.8H8.9V7.6a.9.9 0 1 0-1.8 0Z"/>
  </svg>
}
