//This is the navigation for auth flows
//A stack based navigator is used to make the nav go forwards and backwards
import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import type { AuthStackParams } from "../navigation/types";
import LoginScreen from  "../screens/auth/LoginScreen"
import SignupScreen from "../screens/auth/SignupScreen";
import DashboardScreen from "../screens/dashboard/DashboardScreen";
import ForgotPasswordScreen from "../screens/auth/ForgotPasswordScreen";

const Stack = createNativeStackNavigator<AuthStackParams>();

export default function AuthStack(){
    return(
        <Stack.Navigator screenOptions={{ headerShown: false}}>
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />  
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />  
        <Stack.Screen name="Dashboard" component={DashboardScreen} />      
        </Stack.Navigator>
    )
}