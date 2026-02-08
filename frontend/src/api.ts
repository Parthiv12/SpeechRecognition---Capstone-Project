import axios, {
    AxiosInstance,
    InternalAxiosRequestConfig,
} from "axios";
import Constants from 'expo-constants';
import { ACCESS_TOKEN } from "./constants";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
const API_URL: string | undefined = Constants.expoConfig?.extra?.API_URL;
if (!API_URL) {
    throw new Error("API_Url is not defined. Check .env, api.ts");
}

const getAccessToken = async (): Promise<string | null> => {
    try {
        return await SecureStore.getItemAsync(ACCESS_TOKEN);
    } catch {
        return null;
    }
}

const api: AxiosInstance = axios.create ({
    baseURL: API_URL,
});

api.interceptors.request.use(
    async (
        config: InternalAxiosRequestConfig
    ): Promise<InternalAxiosRequestConfig> => {
        const token = await getAccessToken();
        
        if (token) {
            config.headers = {
                ...config.headers,
                Authorization: `Bearer ${token}`
            };
        }
        
        
        return config;
    },
    (error: unknown) => Promise.reject(error)
);

export default api
