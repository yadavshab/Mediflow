import type {Metadata,Viewport} from 'next'
import './globals.css'
export const metadata:Metadata={title:'MediFlow • Smart admission',manifest:'/manifest.webmanifest',description:'Private care coordination and authorized facility management.',appleWebApp:{capable:true,statusBarStyle:'default',title:'MediFlow'},icons:{icon:'/icon-192.png',apple:'/icon-192.png'}}
export const viewport:Viewport={themeColor:'#076a59',width:'device-width',initialScale:1}
export default function Root({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
