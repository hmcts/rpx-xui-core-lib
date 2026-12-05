import axios, { AxiosInstance } from 'axios'

export const http: AxiosInstance = axios.create({
    timeout: 15000,
    headers: { common: { 'Content-Type': 'application/json' } },
})
