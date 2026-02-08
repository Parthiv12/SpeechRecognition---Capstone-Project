//This is the navigation for auth flows
//A stack based navigator is used to make the nav go forwards and backwards
import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import type { AuthStackParams } from "../navigation/types";
import LoginScreen from  "../screens/auth/LoginScreen"
import SignupScreen from "../screens/auth/SignupScreen";
import DashboardScreen from "../screens/dashboard/DashboardScreen";
<<<<<<< HEAD
//after we implement the forgot username and password screens:
//import ForgotPasswordScreen from "../screens/auth/ForgotPasswordScreen";
=======
import ForgotPasswordScreen from "../screens/auth/ForgotPasswordScreen";
>>>>>>> sarah-test-2

const Stack = createNativeStackNavigator<AuthStackParams>();

export default function AuthStack(){
    return(
        <Stack.Navigator screenOptions={{ headerShown: false}}>
        <Stack.Screen name="Login" component={LoginScreen} />
<<<<<<< HEAD
        <Stack.Screen name="Signup" component={SignupScreen} />    
        <Stack.Screen name="Dashboard" component={DashboardScreen} />
=======
        <Stack.Screen name="Signup" component={SignupScreen} />  
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />  
        <Stack.Screen name="Dashboard" component={DashboardScreen} />      
>>>>>>> sarah-test-2
        </Stack.Navigator>
    )
}